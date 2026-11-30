import { GooglePlace } from '@/store/usePlanStore';

// 하루 일정에서 슬롯(호텔·공항)의 앞/뒤 위치 규칙 — 한 곳에서만 정의한다.
// 정렬·드래그·자동생성·챗봇 제안 등 일반 장소 순서를 바꾸는 모든 경로가 이 함수로 슬롯을 다시 붙인다.
// (예전엔 같은 분기가 5곳에 복사돼 있어 슬롯 종류를 늘리면 전부 고쳐야 했다)

// 일반 장소가 하나도 없던 날(슬롯만 있음)의 기본 배치 — applyTripConfig가 슬롯을 넣는 순서와 같다
function defaultSlotSplit(slots: GooglePlace[], dayIndex: number, totalDays: number) {
  const of = (t: NonNullable<GooglePlace['slotType']>) => slots.filter((p) => p.slotType === t);
  if (dayIndex === 0) {
    // 첫날: 출국·도착 공항 → (일정) → 호텔 체크인
    return { before: slots.filter((p) => p.slotType === 'airport_depart' || p.slotType === 'airport_arrive'), after: of('hotel') };
  }
  if (dayIndex === totalDays - 1) {
    // 마지막날: 호텔 체크아웃 → (일정) → 현지 출국(arrive) → 집 도착(depart)
    return { before: of('hotel'), after: [...of('airport_arrive'), ...of('airport_depart')] };
  }
  // 중간날: 아침 호텔 → (일정) → 저녁 호텔
  const hotels = of('hotel');
  return { before: hotels.slice(0, 1), after: hotels.slice(1) };
}

/**
 * dayPlaces(그날 현재 목록)의 슬롯은 제자리에 두고, 일반 장소 자리를 normals로 바꾼 목록을 반환한다.
 * - 그날 일반 장소가 있었으면: 첫 일반 장소 앞의 슬롯은 앞에, 마지막 일반 장소 뒤의 슬롯은 뒤에
 * - 슬롯만 있던 날이면: 날짜 위치(첫날·마지막날·중간날)에 따른 기본 배치
 */
export function arrangeWithSlots(
  dayPlaces: GooglePlace[],
  normals: GooglePlace[],
  dayIndex: number,
  totalDays: number,
): GooglePlace[] {
  const firstNormal = dayPlaces.findIndex((p) => !p.slotType);
  if (firstNormal === -1) {
    const { before, after } = defaultSlotSplit(dayPlaces.filter((p) => p.slotType), dayIndex, totalDays);
    return [...before, ...normals, ...after];
  }
  const lastNormal = dayPlaces.findLastIndex((p) => !p.slotType);
  const before = dayPlaces.slice(0, firstNormal).filter((p) => p.slotType);
  const after = dayPlaces.slice(lastNormal + 1).filter((p) => p.slotType);
  return [...before, ...normals, ...after];
}
