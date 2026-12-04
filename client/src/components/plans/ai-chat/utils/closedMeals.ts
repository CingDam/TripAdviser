import { nestApi } from '@/config/api.config';
import type { GooglePlace } from '@/store/usePlanStore';
import { hoursConflict, type OpeningPeriod } from '@/utils/openingHours';

const MEAL_SLOTS = new Set(['점심', '저녁']);
// 하루에 바꾸는 식당 수 상한 — 점심·저녁 두 자리
const MAX_SWAPS = 2;
// 대신 넣을 식당도 그 시간에 닫혀 있을 수 있다 — 예비를 이만큼까지 확인한다(장소 확인·영업시간 조회 비용)
const MAX_TRIES_PER_SLOT = 2;

type Hours = Record<string, OpeningPeriod[] | null>;

// Nest가 7일 캐시한 영업시간 — Places 상세(상위 요금)를 직접 부르지 않는다
async function fetchHours(placeIds: string[]): Promise<Hours> {
  const { data } = await nestApi.post<Hours>('/place-search/opening-hours', { placeIds });
  return data;
}

async function findOpenRestaurant(
  slot: string,
  date: string,
  next: () => Promise<GooglePlace | null>,
): Promise<GooglePlace | null> {
  for (let i = 0; i < MAX_TRIES_PER_SLOT; i++) {
    const candidate = await next();
    if (!candidate) return null;
    try {
      const hours = await fetchHours([candidate.place_id]);
      if (!hoursConflict(hours[candidate.place_id], date, slot)) return candidate;
    } catch {
      return candidate; // 영업시간을 모르면 넣는다 — 화면이 모르는 걸 경고하지 않는 것과 같은 기준
    }
  }
  return null;
}

// 점심·저녁 자리의 식당이 그 시간에 문을 닫으면 예비 식당으로 바꾼다.
// 정렬은 순서만 바꿀 수 있어, 점심만 하는 식당이 저녁 자리에 경고를 단 채 남았다(2026-12-04 슈젠지 일정).
// 바꾼 게 있으면 새 목록(다시 정렬해야 한다), 없거나 영업시간을 못 받으면 null
export async function swapClosedMeals(
  sorted: GooglePlace[],
  date: string,
  nextRestaurant: () => Promise<GooglePlace | null>,
): Promise<GooglePlace[] | null> {
  const meals = sorted.filter((p) => p.category === '식당' && p.timeSlot && MEAL_SLOTS.has(p.timeSlot));
  if (meals.length === 0) return null;
  let hours: Hours;
  try {
    hours = await fetchHours(meals.map((m) => m.place_id));
  } catch {
    return null;
  }

  const out = [...sorted];
  let swaps = 0;
  for (const meal of meals) {
    if (swaps >= MAX_SWAPS) break;
    const slot = meal.timeSlot as string;
    if (!hoursConflict(hours[meal.place_id], date, slot)) continue;
    const replacement = await findOpenRestaurant(slot, date, nextRestaurant);
    if (!replacement) continue;
    out[out.indexOf(meal)] = replacement;
    swaps++;
  }
  return swaps > 0 ? out : null;
}
