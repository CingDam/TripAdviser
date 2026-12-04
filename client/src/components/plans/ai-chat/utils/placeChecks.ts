import type { GooglePlace } from '@/store/usePlanStore';
import { haversineKm } from '@/utils/transitStops';

// 한 도시 여행에서 받아들이는 거리 — 도시 중심에서 이보다 멀면 근교 당일치기라 이동 없이 하루에 넣을 수 없다.
// (시즈오카 일정에 이즈 슈젠지(약 55km)가 하루 통째로 들어간 적이 있다)
export const SINGLE_CITY_RADIUS_KM = 30;
// 이보다 가까운 관광지 두 곳은 사실상 같은 곳이다 — 이름만 다른 같은 명소(돗코노유·Tokkonoyu),
// 한 건물 안의 여러 시설(드림 플라자 안 테마파크·쇼핑몰)
export const NEAR_DUPLICATE_KM = 0.1;

// 식사 자리는 같은 건물에 붙어 있어도 정상이다(테마파크 옆 푸드코트) — 근접 중복 검사에서 뺀다
const MEAL_CATEGORIES = new Set(['식당', '카페']);
// 구글 분류 중 카페로 볼 수 있는 것
const CAFE_TYPES = new Set([
  'cafe', 'coffee_shop', 'bakery', 'dessert_shop', 'tea_house', 'confectionery', 'ice_cream_shop',
  'cake_shop', 'donut_shop', 'chocolate_shop', 'juice_shop', 'cat_cafe', 'dog_cafe',
]);
// 카페 분류가 함께 붙어 있어도 카페 자리에 맞지 않는 곳 — 패스트푸드(맥카페가 cafe로 잡힌다), 숙소
const NOT_CAFE_TYPES = new Set(['fast_food_restaurant', 'hamburger_restaurant', 'lodging', 'hotel', 'japanese_inn']);

export type RejectReason = 'far' | 'not_cafe' | 'near_duplicate';

export interface KeptPlace {
  place: GooglePlace;
  category: string;
}

// 장소 확인(resolve) 결과를 일정에 넣어도 되는지 — 안 되면 이유, 되면 null. 걸린 자리는 예비 후보로 채운다.
// center는 한 도시 여행일 때만 넘긴다(여러 도시·근교를 직접 정한 여행은 거리를 보지 않는다)
export function rejectReason(
  place: GooglePlace,
  category: string,
  kept: KeptPlace[],
  center: { lat: number; lng: number } | null,
): RejectReason | null {
  if (center && haversineKm(center, place.location) > SINGLE_CITY_RADIUS_KM) return 'far';

  // 분류를 모르면(빈 목록) 판단하지 않는다 — 모르는 걸 버리지 않는다
  const types = place.types ?? [];
  if (category === '카페' && types.length > 0) {
    if (types.some((t) => NOT_CAFE_TYPES.has(t)) || !types.some((t) => CAFE_TYPES.has(t))) return 'not_cafe';
  }

  if (!MEAL_CATEGORIES.has(category)) {
    const dup = kept.some((k) => !MEAL_CATEGORIES.has(k.category)
      && haversineKm(k.place.location, place.location) < NEAR_DUPLICATE_KM);
    if (dup) return 'near_duplicate';
  }
  return null;
}
