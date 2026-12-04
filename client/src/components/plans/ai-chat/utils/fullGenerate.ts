import { nestApi } from '@/config/api.config';
import usePlanStore, { type GooglePlace, type DayPlan } from '@/store/usePlanStore';
import { relativeDayLabel } from '../types';
import { insertTransitStops } from '@/utils/transitStops';
import { sortDayPlaces } from '@/utils/aiSort';
import { arrangeWithSlots } from '@/utils/slotLayout';
import { detectOutlierIndices, findNearbyReplacement } from './routeOutlier';
import { rejectReason, type KeptPlace } from './placeChecks';
import { swapClosedMeals } from './closedMeals';

// ai-server가 예산을 받았을 때 돌려주는 예상 경비 — over_budget은 서버가 실제 금액으로 다시 판정한 값
export interface BudgetEstimate {
  estimated_total_krw: number;
  over_budget: boolean;
  note: string;
}

type GeneratedPlace = { name: string; category: string; city?: string; reason: string };

export async function runFullGenerate(
  city: string,
  dayPlans: DayPlan[],
  travelStyle: string | null,
  dayCities: Record<string, string>,
  addPlaceToDayPlan: (date: string, place: GooglePlace) => void,
  reorderDayPlan: (date: string, places: GooglePlace[]) => void,
  hotelName?: string | null,
  onProgress?: (text: string, progress?: { current: number; total: number }) => void,
  mustVisit?: string[],
  regenerateDates?: string[],
  arrivalTime?: string | null,
  departureTime?: string | null,
  // 취소 신호 — abort 시 다음 단계 진입을 멈추고 지금까지 추가분만 남긴다
  signal?: AbortSignal,
  // 1인 예산(원, 항공·숙박 제외) — 있으면 ai-server가 그 안에 맞춰 짜고 예상 경비를 돌려준다
  budgetKrw?: number | null,
): Promise<{ totalAdded: number; totalFailed: number; budgetEstimate: BudgetEstimate | null }> {
  const dates = dayPlans.map((d) => d.date);
  // 재생성 대상 날짜 — 이미 장소가 있어도 비우고 다시 채운다 (그 외 채워진 날은 건너뜀)
  const regenSet = new Set(regenerateDates ?? []);
  onProgress?.(`**${city}** ${dayPlans.length}일 일정을 구상하고 있어요...`);
  const res = await nestApi.post<{
    city: string;
    // places[].city — 하루 안에서 도시가 바뀌는 날(교토 오후→오사카 저녁)의 장소별 도시
    // reserves — ai-server가 시간 예산에 못 넣은 후보(점수 높은 순). 장소 확인에 실패한 자리를 채운다
    day_plans: { date: string; city?: string; places: GeneratedPlace[]; reserves?: GeneratedPlace[] }[];
    budget_estimate?: BudgetEstimate | null;
  }>('/ai/generate', {
    city,
    dates,
    day_cities: dayCities,
    ...(travelStyle ? { style: travelStyle } : {}),
    ...(hotelName ? { hotel_name: hotelName } : {}),
    ...(mustVisit && mustVisit.length > 0 ? { must_visit: mustVisit } : {}),
    // 첫날·마지막날 가용시간 — ai-server가 반나절/귀국일 장소 수를 차등 결정
    ...(arrivalTime ? { arrival_time: arrivalTime } : {}),
    ...(dates.length > 1 && departureTime ? { departure_time: departureTime } : {}),
    // 예산이 없으면 필드 자체를 보내지 않는다(ai-server는 0원을 거부)
    ...(budgetKrw ? { budget_krw: budgetKrw } : {}),
    // 하루 장소 수는 ai-server가 이 속도와 장소 사이 거리로 정한다 — 호출 시점 값을 읽는다
    pace: usePlanStore.getState().travelPace,
  }, { signal });

  let totalAdded = 0;
  let totalFailed = 0;

  // 장소를 채울(skip이 아닌) 날짜만 카운트 — 진행률 N/M 표시용
  const fillableDates = res.data.day_plans.filter((dp) => dp.places && dp.places.length > 0).map((dp) => dp.date);
  let dayCounter = 0;
  // 일정 전체에서 이미 쓴 장소 — AI가 다른 이름으로 같은 곳을 내거나(오사카성·오사카 성 천수각) 다른 날에 다시 넣어도
  // resolve 결과(place_id)가 같으면 한 번만 넣는다. 다시 짤 날의 기존 장소는 곧 비우므로 뺀다
  // AI 생성 결과에만 적용 — 점심·저녁 같은 식당처럼 일부러 다시 가는 곳은 사용자가 직접 추가한다(allowDuplicate)
  const usedIds = new Set(
    dayPlans
      .filter((d) => !regenSet.has(d.date))
      .flatMap((d) => d.places.filter((p) => !p.slotType).map((p) => p.place_id)),
  );

  // 한 도시 여행이면 그 도시 중심 — 이보다 먼 장소는 받지 않는다(placeChecks). 날짜별 도시·여러 도시면 보지 않는다
  const tripCities = usePlanStore.getState().tripCities;
  const soleCity = Object.keys(dayCities).length === 0 && tripCities.length === 1 ? tripCities[0] : null;
  const center = soleCity && soleCity.lat !== null && soleCity.lng !== null ? { lat: soleCity.lat, lng: soleCity.lng } : null;
  // 사용자가 꼭 가겠다고 한 곳은 거리·중복·카페 검사로 버리지 않는다
  const mustNames = new Set((mustVisit ?? []).map((n) => n.trim()));

  for (const dp of res.data.day_plans) {
    if (signal?.aborted) break; // 취소 — 이미 채운 날까지만 남기고 종료
    // skip day — AI가 places를 빈 배열로 반환 → 이동/귀국일이므로 그냥 건너뜀
    if (!dp.places || dp.places.length === 0) continue;
    const existing = dayPlans.find((d) => d.date === dp.date);
    const hasNormal = existing?.places.some((p) => !p.slotType) ?? false;
    const isRegen = regenSet.has(dp.date);
    // 이미 장소가 있는 날은 기본 건너뜀. 단 재생성 대상이면 기존 일반 장소를 비우고 다시 채운다(슬롯 유지)
    if (hasNormal && !isRegen) continue;
    if (hasNormal && isRegen && existing) {
      reorderDayPlan(dp.date, existing.places.filter((p) => p.slotType));
    }

    dayCounter++;
    // 절대 'N일차'는 마지막날만 재생성 시 어색 — 첫날/마지막날은 상대 표현으로 표시
    const dayLabel = relativeDayLabel(dp.date, dates);
    const dayProgress = { current: dayCounter, total: fillableDates.length };
    onProgress?.(`${dayLabel} 장소를 조회하는 중이에요...`, dayProgress);

    // dp.city: AI가 날짜별로 반환하는 도시명. 빈 문자열이면 dayCities 매핑 → 기본 city 순으로 fallback
    // 단 "교토→오사카"처럼 화살표가 섞인 다중 도시는 resolve에 그대로 쓰면 geocode가 실패하므로
    // 날짜 대표값으로는 첫 도시만 폴백에 쓰고, 실제 도시는 아래 place.city를 우선한다
    // dayCities 값엔 "오사카 (오사카 성)"처럼 날짜 지정 장소가 괄호로 붙을 수 있어 괄호도 제거한다
    const dayCityRaw = dp.city || dayCities[dp.date] || city;
    const dayCityFallback = dayCityRaw.split('→')[0].split('(')[0].trim() || city;
    const resolvedPlaces: GooglePlace[] = [];

    // 확인에 실패하거나 이미 넣은 곳이면 예비로 자리를 채운다 — 빠진 만큼 줄어 하루 장소가 6~7곳이 되던 문제.
    // 같은 종류를 먼저 쓴다(식당이 빠지면 식당으로), 없으면 점수가 가장 높은 예비
    const reserves = [...(dp.reserves ?? [])];
    const queue = [...dp.places];
    const kept: KeptPlace[] = [];
    // 장소 확인 + 넣어도 되는지 검사(너무 먼 곳·카페가 아닌 카페·사실상 같은 곳은 받지 않는다).
    // 'duplicate'는 이미 넣은 곳, 'missing'은 못 찾았거나 받지 않은 곳 — 둘 다 예비로 자리를 채운다
    const resolveAccepted = async (place: GeneratedPlace): Promise<GooglePlace | 'duplicate' | 'missing'> => {
      // 장소별 도시(place.city)가 있으면 우선 — 하루 내 도시 전환 시 각 장소를 올바른 도시로 검색
      const resolveCity = place.city?.trim() || dayCityFallback;
      const resolved = await nestApi.post<GooglePlace | null>(
        '/place-search/resolve',
        { name: place.name, city: resolveCity, category: place.category },
        { signal },
      );
      if (!resolved.data) return 'missing';
      if (usedIds.has(resolved.data.place_id)) return 'duplicate';
      if (!mustNames.has(place.name.trim()) && rejectReason(resolved.data, place.category, kept, center)) return 'missing';
      usedIds.add(resolved.data.place_id);
      const gp = { ...resolved.data, rating: null, category: place.category };
      kept.push({ place: gp, category: place.category });
      return gp;
    };
    // 문 닫는 시간에 놓인 식당을 바꿀 예비 식당 — 같은 검사를 거친다(closedMeals)
    const nextRestaurant = async (): Promise<GooglePlace | null> => {
      for (let idx = reserves.findIndex((r) => r.category === '식당'); idx >= 0;
        idx = reserves.findIndex((r) => r.category === '식당')) {
        const candidate = reserves.splice(idx, 1)[0];
        try {
          const r = await resolveAccepted(candidate);
          if (typeof r !== 'string') return r;
        } catch {
          if (signal?.aborted) return null;
        }
      }
      return null;
    };
    for (let i = 0; i < queue.length; i++) {
      if (signal?.aborted) break;
      const place = queue[i];
      let filled = false;
      let notFound = false;
      try {
        const r = await resolveAccepted(place);
        if (typeof r !== 'string') {
          addPlaceToDayPlan(dp.date, r);
          resolvedPlaces.push(r);
          totalAdded++;
          filled = true;
        } else if (r === 'missing') {
          notFound = true;
        }
        // 'duplicate' — 이미 넣은 장소라 건너뛴다(못 찾은 것이 아니라 실패 수에 넣지 않는다)
      } catch {
        if (signal?.aborted) break; // 취소로 끊긴 요청은 실패로 세지 않는다
        notFound = true;
      }
      if (filled) continue;
      const sameKind = reserves.findIndex((r) => r.category === place.category);
      const next = reserves.splice(sameKind >= 0 ? sameKind : 0, 1)[0];
      if (next) queue.push(next);
      // 예비로 메웠으면 사용자에게는 빠진 게 없다 — 못 메운 것만 실패로 센다
      else if (notFound) totalFailed++;
    }
    // 취소 — 이미 추가된 장소는 그대로 두고 교정·정렬 없이 종료
    if (signal?.aborted) break;

    // 동선 검증/교정 — sort 전에 고립 장소를 가까운 실재 장소로 교체.
    // resolve가 이미 스토어에 추가했고, sort 성공 시 아래 reorderDayPlan이 그 날을 교체본으로 덮어쓴다.
    // 단 sort에 못 들어가거나(2곳 미만) 실패하면 원본이 남으므로, 교체가 있었으면 별도 동기화한다.
    let replaced = false;
    if (resolvedPlaces.length >= 3) {
      const outlierIdx = detectOutlierIndices(resolvedPlaces);
      if (outlierIdx.length > 0) {
        onProgress?.(`${dayLabel} 동선에서 벗어난 장소를 가까운 곳으로 바꾸는 중이에요...`, dayProgress);
        // must_visit·슬롯은 사용자 의도/고정 장소라 교체 금지. 교체 후보 중복 방지용 현재 place_id 집합
        const protectedNames = new Set((mustVisit ?? []).map((n) => n.trim()));
        const currentIds = new Set(resolvedPlaces.map((p) => p.place_id));
        const outlierSet = new Set(outlierIdx);
        // anchor = 고립이 아닌 장소들 — 이들의 중심이 '진짜 그 날 동선'의 위치
        const anchors = resolvedPlaces.filter((_, i) => !outlierSet.has(i));
        for (const idx of outlierIdx) {
          const target = resolvedPlaces[idx];
          if (target.slotType || protectedNames.has(target.name.trim())) continue;
          const replacement = await findNearbyReplacement(target, anchors, currentIds);
          if (replacement) {
            currentIds.delete(target.place_id);
            currentIds.add(replacement.place_id);
            resolvedPlaces[idx] = replacement;
            replaced = true;
          }
        }
      }
    }

    if (resolvedPlaces.length >= 2) {
      try {
        onProgress?.(`${dayLabel} 동선을 정렬하고 이동 거점을 찾는 중이에요...`, dayProgress);
        // 재생성일은 위에서 일반 장소를 이미 비웠으므로 슬롯만 기준으로 삼는다 —
        // 옛 normal 장소가 섞인 스냅샷을 쓰면 firstNormalIdx slice가 지운 장소를 되살린다
        const existingPlaces = isRegen
          ? (existing?.places ?? []).filter((p) => p.slotType)
          : existing?.places ?? [];
        const dayIndex = dayPlans.findIndex((d) => d.date === dp.date);
        const isFirst = dayIndex === 0;

        // 첫날만 도착 공항(airport_arrive)을 앞에 붙여 공항→첫 관광지 구간에도 하차역을 넣는다
        // 마지막날 after 공항(귀국편)은 한국 공항이므로 anchor 불가 — 수백km 떨어져 거리 판단이 무의미
        const airportArrive = existingPlaces.find((p) => p.slotType === 'airport_arrive');
        const anchorBefore = isFirst && airportArrive ? airportArrive : null;

        // 먼저 동선 정렬 — 역 삽입은 정렬 확정된 순서의 인접 구간 기준이어야 한다.
        // (정렬 전 순서로 역을 끼우면 sort가 관광지를 재배치할 때 역이 엉뚱한 구간에 남는다)
        let sortedPlaces = await sortDayPlaces(resolvedPlaces, dp.date, signal);
        // 점심·저녁 자리 식당이 그 시간에 닫혀 있으면 예비 식당으로 바꿔 한 번 더 정렬한다
        const swapped = await swapClosedMeals(sortedPlaces, dp.date, nextRestaurant);
        if (swapped) {
          onProgress?.(`${dayLabel} 그 시간에 문 닫는 식당을 바꾸는 중이에요...`, dayProgress);
          try {
            sortedPlaces = await sortDayPlaces(swapped, dp.date, signal);
          } catch {
            // 다시 정렬하지 못하면 첫 정렬 결과를 그대로 쓴다 — 바꾸려다 이미 된 정렬까지 잃지 않게
          }
        }

        // 정렬된 순서에 anchor를 앞에 붙여 구간별 하차역 삽입 — anchor는 삽입 기준에만 사용, 결과에서 제거
        const placesForTransit = [
          ...(anchorBefore ? [anchorBefore] : []),
          ...sortedPlaces,
        ];
        const withTransitFull = await insertTransitStops(placesForTransit, signal);
        const slotPlaces = anchorBefore
          ? withTransitFull.filter((p) => p.place_id !== anchorBefore.place_id)
          : withTransitFull;
        reorderDayPlan(dp.date, arrangeWithSlots(existingPlaces, slotPlaces, dayIndex, dayPlans.length));
        replaced = false; // sort가 교체본까지 반영 완료 — 아래 동기화 불필요
      } catch {
        // 정렬 실패 — 교체본은 아래 동기화에서 반영(replaced 유지)
      }
    }

    // sort에 못 들어갔거나(2곳 미만) sort가 실패한 경우의 교체 동기화.
    // resolve가 추가한 원본 고립 장소가 스토어에 남아 있으므로 교체본으로 덮어쓴다.
    // sort 성공 시엔 위에서 replaced=false로 꺼져 이 블록을 건너뛴다.
    // 정렬·역삽입은 없는 폴백 경로라 슬롯(공항·호텔)을 앞에 두고 교체본을 잇는 단순 재구성으로 충분.
    if (replaced) {
      const slots = (existing?.places ?? []).filter((p) => p.slotType);
      reorderDayPlan(dp.date, [...slots, ...resolvedPlaces]);
    }
  }

  return { totalAdded, totalFailed, budgetEstimate: res.data.budget_estimate ?? null };
}
