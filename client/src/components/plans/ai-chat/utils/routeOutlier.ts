import { nestApi } from '@/config/api.config';
import type { GooglePlace } from '@/store/usePlanStore';
import { haversineKm } from '@/utils/transitStops';

// 동선 검증 — 자동생성 직후 같은 날 장소가 동선상 고립됐는지 판단
// 최근접 이웃(가장 가까운 같은 날 장소)까지 거리가 이 값 초과면 '고립'으로 본다.
// 중심점 거리 대신 최근접을 쓰는 이유 — 장소가 두 구역으로 갈리면 중심점은 빈 허공에 찍혀
// 모두가 '약간 멀어' 아무도 안 잡힌다. 최근접은 진짜 외딴 장소만 정확히 포착한다.
const OUTLIER_NN_KM = 3; // km — 도보·짧은 이동권 밖. 도시 규모마다 다르지만 보수적으로 잡아 오교체 방지
// 교체 후보 검색 반경 — 고립 아닌 나머지 장소들의 중심에서 이 반경 안을 찾는다
const REPLACE_SEARCH_RADIUS_M = 2000;


// 같은 날 장소들 중 동선상 고립된 장소들의 인덱스를 반환한다.
// 각 장소의 '최근접 이웃까지 거리'가 OUTLIER_NN_KM를 넘으면 고립으로 판정.
// 장소가 3곳 미만이면 비교 의미가 없어 빈 배열 반환.
export function detectOutlierIndices(places: GooglePlace[]): number[] {
  if (places.length < 3) return [];
  const outliers: number[] = [];
  for (let i = 0; i < places.length; i++) {
    let nearest = Infinity;
    for (let j = 0; j < places.length; j++) {
      if (i === j) continue;
      const d = haversineKm(places[i].location, places[j].location);
      if (d < nearest) nearest = d;
    }
    if (nearest > OUTLIER_NN_KM) outliers.push(i);
  }
  return outliers;
}

// 좌표 목록의 평균 중심점 — 교체 후보를 찾을 기준 좌표
function centroid(places: GooglePlace[]): { lat: number; lng: number } {
  const sum = places.reduce(
    (acc, p) => ({ lat: acc.lat + p.location.lat, lng: acc.lng + p.location.lng }),
    { lat: 0, lng: 0 },
  );
  return { lat: sum.lat / places.length, lng: sum.lng / places.length };
}

// nearby 검색이 반환하는 장소 — searchNearby와 동일 구조(평점 포함, POPULARITY 정렬)
type NearbyResult = {
  place_id: string;
  name: string;
  formatted_address: string;
  location: { lat: number; lng: number };
  types?: string[];
};

// 고립 장소를 같은 카테고리의 가까운 실재 장소로 교체한다.
// anchor(고립 아닌 나머지) 중심 반경에서 nearby 검색 → 이미 일정에 없는 첫 후보로 교체.
// 후보가 없으면 null — 호출부가 원본 유지. LLM 호출 없음(좌표 반경 검색이라 가까움·실재 모두 보장).
export async function findNearbyReplacement(
  outlier: GooglePlace,
  anchors: GooglePlace[],
  existingIds: Set<string>,
): Promise<GooglePlace | null> {
  const category = outlier.category;
  // nearby가 매핑하는 카테고리가 아니면(교통·호텔 등) 교체 시도 안 함 — 동선 교정 대상 아님
  if (!category || !['식당', '카페', '관광지', '쇼핑', '자연', '문화'].includes(category)) return null;
  try {
    const center = centroid(anchors);
    const res = await nestApi.post<NearbyResult[]>('/place-search/nearby', {
      lat: center.lat,
      lng: center.lng,
      category,
      radius: REPLACE_SEARCH_RADIUS_M,
    });
    const candidates = res.data ?? [];
    // 이미 일정에 있는 장소·고립 장소 자신은 제외. nearby는 POPULARITY순이라 첫 유효 후보가 최적
    const chosen = candidates.find(
      (c) => c.place_id && !existingIds.has(c.place_id) && c.place_id !== outlier.place_id,
    );
    if (!chosen) return null;
    return {
      place_id: chosen.place_id,
      name: chosen.name,
      formatted_address: chosen.formatted_address,
      location: chosen.location,
      types: chosen.types ?? [],
      rating: null,
      category,
    };
  } catch {
    return null;
  }
}
