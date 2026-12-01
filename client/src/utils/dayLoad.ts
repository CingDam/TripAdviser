import type { GooglePlace, TransitMode } from '@/store/usePlanStore';
import { estimateWalk } from './walkEstimate';

// 하루 일정 과밀 판정 — 장소 사이 이동시간(추정)의 합과 장소 수로 '빡빡한 날'을 알려준다.
// 실제 경로 조회(Routes API) 없이 직선거리로 근사한다 — 경고용이라 정확한 시간보다 규모가 중요하다

// 수단별 평균 속도(km/h)와 갈아타기·대기 같은 고정 시간(분) — 도시 안 이동 기준의 보수적인 근사치
// 거리는 도보 우회 계수(1.3)가 들어간 값이라 속도를 그만큼 높여 잡는다
const SPEED_KMH: Record<Exclude<TransitMode, '도보'>, number> = { 전철: 35, 버스: 22, 기차: 80, 차량: 35 };
const FIXED_MIN: Record<Exclude<TransitMode, '도보'>, number> = { 전철: 10, 버스: 10, 기차: 15, 차량: 5 };

// 이 이상이면 경고 — 하루 이동 3시간, 관광 장소 8곳(식사 포함)이 일반적인 '무리한 하루' 기준
export const MAX_TRAVEL_MIN = 180;
export const MAX_PLACES = 8;

// 한 구간 이동시간(분). 수단을 모르면 거리로 도보/차량을 가른다
export function legMinutes(from: GooglePlace, to: GooglePlace, useCar: boolean): number | null {
  const walk = estimateWalk(from.location, to.location);
  if (!walk) return null;
  const mode: TransitMode = to.transitMode ?? (walk.isDrive ? (useCar ? '차량' : '전철') : '도보');
  if (mode === '도보') return walk.minutes;
  return Math.round((walk.km / SPEED_KMH[mode]) * 60 + FIXED_MIN[mode]);
}

export interface DayLoad {
  travelMin: number;
  placeCount: number;
  warning: string | null;
}

// places: 그날의 장소(숙소·공항 슬롯 포함, 순서대로). 교통 거점(하차역)은 장소 수에서 뺀다
export function dayLoad(places: GooglePlace[], useCar: boolean): DayLoad {
  let travelMin = 0;
  for (let i = 0; i + 1 < places.length; i++) travelMin += legMinutes(places[i], places[i + 1], useCar) ?? 0;
  const placeCount = places.filter((p) => !p.slotType && p.category !== '교통').length;

  const hours = Math.floor(travelMin / 60);
  const mins = travelMin % 60;
  const travelText = hours > 0 ? `약 ${hours}시간${mins >= 10 ? ` ${mins}분` : ''}` : `약 ${mins}분`;

  let warning: string | null = null;
  if (travelMin >= MAX_TRAVEL_MIN && placeCount > MAX_PLACES) {
    warning = `장소 ${placeCount}곳에 이동만 ${travelText} — 하루에 넣기엔 빡빡해요`;
  } else if (travelMin >= MAX_TRAVEL_MIN) {
    warning = `이동만 ${travelText}이에요 — 먼 장소를 다른 날로 옮겨 보세요`;
  } else if (placeCount > MAX_PLACES) {
    warning = `장소가 ${placeCount}곳이에요 — 한곳당 머무는 시간이 짧아질 수 있어요`;
  }
  return { travelMin, placeCount, warning };
}
