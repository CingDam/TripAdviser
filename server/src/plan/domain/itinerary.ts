import { DomainRuleError } from '../../common/domain-rule.error';
import { TripPeriod, toDateOnly } from './trip-period';

// 하루·전체 장소 수 상한 — 정상 사용(하루 10~20곳)보다 넉넉하게, 비정상적으로 큰 요청만 막는다
export const MAX_STOPS_PER_DAY = 50;
export const MAX_STOPS_TOTAL = 500;

// tb_day_plan 컬럼 길이 — 넘으면 DB가 거부해 저장 전체가 500으로 실패한다
const LIMIT = {
  placeId: 100,
  locationName: 50,
  address: 100,
  tel: 20,
  memo: 200,
} as const;

export interface StopInput {
  planDate: string;
  sortOrder: number;
  placeId?: string | null;
  locationName?: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  tel?: string | null;
  memo?: string | null;
}

// 저장 가능한 상태로 정규화된 장소 한 곳
export interface Stop {
  planDate: string;
  sortOrder: number;
  placeId: string | null;
  locationName: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  tel: string | null;
  memo: string | null;
}

const clip = (v: string | null | undefined, max: number): string | null =>
  v == null ? null : v.slice(0, max);

/**
 * 값 객체 — 일정의 날짜별 장소 목록. 만들어지는 순간 아래 불변식을 보장한다.
 * - 모든 장소의 날짜가 여행 기간 안에 있다
 * - 좌표는 위도·경도가 함께 있고 유효 범위다
 * - 날짜마다 순서가 0부터 빈틈·중복 없이 매겨진다 (보낸 순서를 유지)
 * - 텍스트는 DB 컬럼 길이에 맞게 잘린다 (장소 ID는 자르면 다른 장소가 되므로 거부)
 * - 같은 장소(placeId)가 하루에 여러 번 나와도 된다 (점심·저녁 같은 식당, 들렀다 돌아오는 역)
 * 클라이언트가 같은 정리를 해서 보내더라도, 규칙의 주인은 여기다.
 */
export class Itinerary {
  private constructor(readonly stops: readonly Stop[]) {}

  static from(items: readonly StopInput[], period: TripPeriod): Itinerary {
    if (items.length > MAX_STOPS_TOTAL) {
      throw new DomainRuleError(
        `한 일정에는 장소를 최대 ${MAX_STOPS_TOTAL}곳까지 저장할 수 있습니다`,
      );
    }

    const byDate = new Map<string, { item: StopInput; index: number }[]>();
    items.forEach((item, index) => {
      const date = toDateOnly(item.planDate);
      if (!period.contains(date)) {
        throw new DomainRuleError(
          `여행 기간 밖의 날짜(${date})에 장소가 있습니다`,
        );
      }
      Itinerary.assertCoordinates(item);
      if (item.placeId && item.placeId.length > LIMIT.placeId) {
        throw new DomainRuleError('장소 ID 형식이 올바르지 않습니다');
      }
      const list = byDate.get(date) ?? [];
      list.push({ item, index });
      byDate.set(date, list);
    });

    const stops: Stop[] = [];
    for (const [date, list] of byDate) {
      if (list.length > MAX_STOPS_PER_DAY) {
        throw new DomainRuleError(
          `하루에는 장소를 최대 ${MAX_STOPS_PER_DAY}곳까지 저장할 수 있습니다 (${date})`,
        );
      }
      // 보낸 sortOrder 순서를 유지하되(같으면 보낸 순서) 0..n-1로 다시 매긴다
      list
        .sort(
          (a, b) => a.item.sortOrder - b.item.sortOrder || a.index - b.index,
        )
        .forEach(({ item }, order) => {
          stops.push({
            planDate: date,
            sortOrder: order,
            placeId: item.placeId ?? null,
            locationName: clip(item.locationName, LIMIT.locationName),
            address: clip(item.address, LIMIT.address),
            lat: item.lat ?? null,
            lng: item.lng ?? null,
            tel: clip(item.tel, LIMIT.tel),
            // 공백뿐인 메모는 없는 것으로 — 빈 메모 칸이 화면에 남지 않게
            memo: clip(item.memo?.trim() || null, LIMIT.memo),
          });
        });
    }
    return new Itinerary(stops);
  }

  get size(): number {
    return this.stops.length;
  }

  private static assertCoordinates({ lat, lng }: StopInput): void {
    const hasLat = lat != null;
    const hasLng = lng != null;
    if (hasLat !== hasLng) {
      throw new DomainRuleError('장소 좌표는 위도와 경도를 함께 보내야 합니다');
    }
    if (hasLat && (Math.abs(lat) > 90 || Math.abs(lng!) > 180)) {
      throw new DomainRuleError('장소 좌표가 유효 범위를 벗어났습니다');
    }
  }
}
