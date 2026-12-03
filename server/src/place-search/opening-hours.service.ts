import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { CacheStore } from '../common/redis/cache-store';

const PLACE_DETAILS_URL = 'https://places.googleapis.com/v1/places';
// 영업시간은 거의 바뀌지 않고, regularOpeningHours는 Place Details Enterprise($20/1천 건) 과금이라 길게 캐시한다.
// 사용자마다·세션마다 다시 부르던 클라이언트 조회를 서버 한 곳으로 모아, 같은 장소는 7일에 한 번만 과금된다
const HOURS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// 없는 장소(404)는 하루만 — 공개 엔드포인트라 임의 id로 키를 쌓을 수 있는데, Redis가 noeviction이라
// 메모리가 차면 인증코드 저장까지 실패한다(railway.md). 짧게 둬 쌓이는 양을 제한한다
const NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000;
// 동시에 부르는 상세 조회 수 — 한꺼번에 부르면 429 위험, 하나씩이면 장소 20곳에 수 초가 걸린다
const HOURS_CONCURRENCY = 5;
const DETAILS_TIMEOUT_MS = 8_000;
const NOT_FOUND = 404;

export interface OpeningPoint {
  day: number;
  hour: number;
  minute: number;
}

export interface OpeningPeriod {
  open: OpeningPoint;
  // null이면 24시간 영업
  close: OpeningPoint | null;
}

interface RawPoint {
  day?: number;
  hour?: number;
  minute?: number;
}

interface RawPeriod {
  open?: RawPoint;
  close?: RawPoint;
}

// Places API(New) JSON은 0인 값을 생략한다 — 일요일(day 0)·정각(minute 0)이 빠진 채로 오므로 0으로 채운다
const toPoint = (p: RawPoint | undefined): OpeningPoint => ({
  day: p?.day ?? 0,
  hour: p?.hour ?? 0,
  minute: p?.minute ?? 0,
});

const hoursKey = (placeId: string) => `places:hours:${placeId}`;

@Injectable()
export class OpeningHoursService {
  private readonly logger = new Logger(OpeningHoursService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly cache: CacheStore,
  ) {}

  // place_id별 영업시간(periods). 빈 배열 = 영업시간 정보 없음, null = 조회 실패·없는 장소 — 둘 다 '판단하지 않음'
  async openingHours(
    placeIds: string[],
  ): Promise<Record<string, OpeningPeriod[] | null>> {
    const result: Record<string, OpeningPeriod[] | null> = {};
    const misses: string[] = [];
    for (const id of new Set(placeIds)) {
      // { p } 래퍼 — 캐시된 null(없는 장소)과 미조회를 구분한다
      const cached = await this.cache.get<{ p: OpeningPeriod[] | null }>(
        hoursKey(id),
      );
      if (cached) result[id] = cached.p;
      else misses.push(id);
    }

    for (let i = 0; i < misses.length; i += HOURS_CONCURRENCY) {
      const batch = misses.slice(i, i + HOURS_CONCURRENCY);
      const fetched = await Promise.all(
        batch.map((id) => this.fetchOpeningHours(id)),
      );
      batch.forEach((id, j) => {
        result[id] = fetched[j];
      });
    }
    return result;
  }

  private async fetchOpeningHours(
    placeId: string,
  ): Promise<OpeningPeriod[] | null> {
    const apiKey = this.config.getOrThrow<string>('GOOGLE_MAPS_API_KEY');
    try {
      const { data } = await axios.get<{
        regularOpeningHours?: { periods?: RawPeriod[] };
      }>(`${PLACE_DETAILS_URL}/${encodeURIComponent(placeId)}`, {
        headers: {
          'X-Goog-Api-Key': apiKey,
          // 이 필드 하나만 — 사진·전화 등을 섞어도 등급은 같지만 응답만 커진다
          'X-Goog-FieldMask': 'regularOpeningHours',
        },
        timeout: DETAILS_TIMEOUT_MS,
      });
      const periods = (data.regularOpeningHours?.periods ?? []).map((p) => ({
        open: toPoint(p.open),
        close: p.close ? toPoint(p.close) : null,
      }));
      await this.cache.set(hoursKey(placeId), { p: periods }, HOURS_TTL_MS);
      return periods;
    } catch (err: unknown) {
      // 없는 place_id(직접 입력 장소 등)는 다시 불러도 같은 결과 — '모름'으로 캐시해 과금 반복을 막는다.
      // 타임아웃·429는 캐시하지 않는다 — 다음 호출에서 다시 시도할 수 있어야 한다
      if (axios.isAxiosError(err) && err.response?.status === NOT_FOUND) {
        await this.cache.set(hoursKey(placeId), { p: null }, NOT_FOUND_TTL_MS);
      } else {
        this.logger.warn(
          `영업시간 조회 실패 — place:${placeId} error:${String(err)}`,
        );
      }
      return null;
    }
  }
}
