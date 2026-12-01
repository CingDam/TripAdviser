// 영업시간 충돌 판정 — AI 정렬이 붙인 시간대(오전·점심·오후·저녁·야간)에 그 장소가 문을 여는지 본다.
// 입력은 Google Places regularOpeningHours.periods 형태(요일 0=일요일)

export interface OpeningPoint {
  day: number;
  hour: number;
  minute: number;
}
export interface OpeningPeriod {
  open: OpeningPoint;
  // 없으면 24시간 영업
  close?: OpeningPoint | null;
}

const DAY_MIN = 24 * 60;
const WEEK_MIN = 7 * DAY_MIN;

// 시간대 → 그 시간대를 대표하는 구간(분). 이 구간과 한 순간이라도 겹치게 열려 있으면 '영업 중'으로 본다
// 경계는 일정 화면의 시간대 설명과 맞춘다(점심 12~14시 등)
export const SLOT_WINDOWS: Record<string, [number, number]> = {
  오전: [9 * 60, 12 * 60],
  점심: [12 * 60, 14 * 60],
  오후: [14 * 60, 18 * 60],
  저녁: [18 * 60, 21 * 60],
  야간: [21 * 60, 24 * 60],
};

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

const toWeekMin = (p: OpeningPoint) => p.day * DAY_MIN + p.hour * 60 + p.minute;

// 영업 구간들을 주 단위 분으로 펼친다 — 자정을 넘기는 구간(토 22시~일 2시)은 다음 주로 이어 붙인다
function weekIntervals(periods: OpeningPeriod[]): [number, number][] {
  const out: [number, number][] = [];
  for (const p of periods) {
    if (!p.close) return [[0, WEEK_MIN * 2]]; // 24시간 영업
    const start = toWeekMin(p.open);
    let end = toWeekMin(p.close);
    if (end <= start) end += WEEK_MIN;
    out.push([start, end]);
    // 주 끝을 넘어간 구간은 주 시작에서도 겹칠 수 있게 한 주 앞당긴 사본을 둔다
    if (end > WEEK_MIN) out.push([start - WEEK_MIN, end - WEEK_MIN]);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (p: OpeningPoint) => `${pad(p.hour)}:${pad(p.minute)}`;

// 그날 영업시간 한 줄 — '10:00–17:00', 여러 구간이면 쉼표로
export function hoursOn(periods: OpeningPeriod[], weekday: number): string | null {
  const today = periods.filter((p) => p.open.day === weekday);
  if (today.length === 0) return null;
  return today.map((p) => (p.close ? `${fmt(p.open)}–${fmt(p.close)}` : '24시간')).join(', ');
}

// 충돌이면 안내 문구, 아니면 null.
// 영업시간 정보가 없거나(빈 배열) 모르는 시간대면 판단하지 않는다 — 모르는 걸 경고하지 않는다
export function hoursConflict(
  periods: OpeningPeriod[] | null | undefined,
  dateStr: string,
  slot: string | null | undefined,
): string | null {
  if (!periods || periods.length === 0 || !slot || !SLOT_WINDOWS[slot]) return null;
  const weekday = new Date(`${dateStr}T00:00:00`).getDay();
  if (Number.isNaN(weekday)) return null;

  const [s, e] = SLOT_WINDOWS[slot];
  const winStart = weekday * DAY_MIN + s;
  const winEnd = weekday * DAY_MIN + e;
  const open = weekIntervals(periods).some(([a, b]) => a < winEnd && b > winStart);
  if (open) return null;

  const today = hoursOn(periods, weekday);
  return today
    ? `${slot}엔 영업하지 않아요 · ${DAY_NAMES[weekday]}요일 ${today}`
    : `${DAY_NAMES[weekday]}요일은 쉬는 날이에요`;
}
