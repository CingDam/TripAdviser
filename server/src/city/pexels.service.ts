import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

export interface PexelsPhoto {
  alt?: string | null;
  src: {
    large2x: string;
    large: string;
  };
}

interface PexelsResponse {
  photos: PexelsPhoto[];
  total_results: number;
}

interface GeocodeResponse {
  status: string;
  results?: {
    address_components: { long_name: string; types: string[] }[];
  }[];
}

const GEOCODE_URL = 'https://maps.googleapis.com/maps/api/geocode/json';
// 후보를 넉넉히 받아 설명(alt)에 도시 이름이 있는 사진을 고른다 — 1장만 받으면 '시즈오카'에 음료 사진이 붙었다
const CANDIDATES = 15;

// 영문 도시 이름이 설명에 들어간 첫 사진 → 없으면 첫 사진 → 결과가 없으면 null
export function pickCityPhoto(
  photos: PexelsPhoto[],
  cityEn: string | null,
): PexelsPhoto | null {
  if (photos.length === 0) return null;
  if (cityEn) {
    const key = cityEn.toLowerCase();
    const matched = photos.find((p) =>
      (p.alt ?? '').toLowerCase().includes(key),
    );
    if (matched) return matched;
  }
  return photos[0];
}

// Google Geocoding 주소 구성요소에서 도시·국가 영문 이름을 고른다
// 도시: locality → 광역 행정구역(도·현) 순, '광주광역시'처럼 도시가 곧 광역단체인 경우를 포함한다
export function englishNames(
  components: { long_name: string; types: string[] }[],
): { city: string | null; country: string | null } {
  const find = (type: string) =>
    components.find((c) => c.types.includes(type))?.long_name ?? null;
  return {
    city: find('locality') ?? find('administrative_area_level_1'),
    country: find('country'),
  };
}

@Injectable()
export class PexelsService {
  private readonly logger = new Logger(PexelsService.name);
  private readonly apiKey: string;
  private readonly baseUrl = 'https://api.pexels.com/v1';

  constructor(
    private readonly config: ConfigService,
    private readonly http: HttpService,
  ) {
    this.apiKey = this.config.getOrThrow<string>('PEXELS_API_KEY');
  }

  // 도시 대표 이미지 URL — 결과 없거나 실패하면 null (도시 생성은 계속 진행)
  // Pexels는 한글 검색어를 잘 못 알아들어 엉뚱한 사진(시즈오카→음료, 광주→부산타워)이 붙었다.
  // 영문 이름으로 검색하고, 설명에 도시 이름이 있는 사진을 우선한다
  async fetchCityImageUrl(
    cityName: string,
    country: string,
  ): Promise<string | null> {
    const en = await this.toEnglish(cityName, country);
    const query = en.city
      ? `${en.city} ${en.country ?? ''} city`.replace(/\s+/g, ' ').trim()
      : `${cityName} ${country}`;

    try {
      const response = await firstValueFrom(
        this.http.get<PexelsResponse>(`${this.baseUrl}/search`, {
          params: {
            query,
            per_page: CANDIDATES,
            orientation: 'landscape',
            // 영문 이름을 못 구했을 때만 한글 검색어 — locale을 주면 Pexels가 한국어로 해석한다
            ...(en.city ? {} : { locale: 'ko-KR' }),
          },
          headers: { Authorization: this.apiKey },
        }),
      );

      const photo = pickCityPhoto(response.data.photos, en.city);
      if (!photo) {
        this.logger.warn(`Pexels 검색 결과 없음 — query="${query}"`);
        return null;
      }
      return photo.src.large2x;
    } catch (error: unknown) {
      this.logger.error(
        `Pexels 이미지 조회 실패 — query="${query}"`,
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }

  // '시즈오카, 일본' → { city: 'Shizuoka', country: 'Japan' } — 실패하면 둘 다 null
  private async toEnglish(
    cityName: string,
    country: string,
  ): Promise<{ city: string | null; country: string | null }> {
    const key = this.config.get<string>('GOOGLE_MAPS_API_KEY');
    if (!key) return { city: null, country: null };
    try {
      const { data } = await firstValueFrom(
        this.http.get<GeocodeResponse>(GEOCODE_URL, {
          params: { address: `${cityName}, ${country}`, language: 'en', key },
        }),
      );
      const first = data.results?.[0];
      return first
        ? englishNames(first.address_components)
        : { city: null, country: null };
    } catch {
      this.logger.warn(`영문 도시명 조회 실패 — ${cityName}, 한글로 검색`);
      return { city: null, country: null };
    }
  }
}
