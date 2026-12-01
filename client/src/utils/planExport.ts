// 일정 내보내기 — 캘린더 파일(.ics) 만들기와 파일 내려받기.
// 저장된 일정에는 시각이 없어(날짜·순서만 있다) 하루를 '종일 일정' 하나로 만들고 장소 순서를 설명에 적는다

export interface ExportablePlace {
  planDate: string;
  sortOrder: number;
  locationName: string | null;
  address: string | null;
  // 본인 일정에만 온다 — 공개 일정 응답에는 메모가 없다
  memo?: string | null;
}

export interface ExportablePlan {
  planNum: number;
  planName: string;
  startDate: string | null;
  endDate: string | null;
  city: { cityName: string; country?: string } | null;
  dayPlans: ExportablePlace[];
}

// 날짜별로 묶고 순서대로 — 저장 순서가 섞여 와도 화면과 같은 순서
export function groupByDay(plan: ExportablePlan): { date: string; places: ExportablePlace[] }[] {
  const byDate = new Map<string, ExportablePlace[]>();
  for (const p of plan.dayPlans) {
    if (!byDate.has(p.planDate)) byDate.set(p.planDate, []);
    byDate.get(p.planDate)!.push(p);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, places]) => ({ date, places: places.sort((a, b) => a.sortOrder - b.sortOrder) }));
}

// iCalendar 텍스트 규칙 — 쉼표·세미콜론·역슬래시·줄바꿈 이스케이프 (RFC 5545 3.3.11)
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// 한 줄 75바이트 제한 — 넘으면 줄을 접고 다음 줄을 공백으로 시작한다(RFC 5545 3.1). 한글은 3바이트라 자주 걸린다
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    const limit = out.length === 0 ? 75 : 74;
    if (enc.encode(cur + ch).length > limit) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const ymd = (d: string) => d.replaceAll('-', '');
function nextDay(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}

export function buildIcs(plan: ExportablePlan, pageUrl: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const days = groupByDay(plan);
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Planit//여행 일정//KO', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(plan.planName)}`];

  // Day 번호는 출발일 기준 — 장소가 없는 날이 빠져도 번호가 밀리지 않게
  const dayNo = (date: string, i: number) =>
    plan.startDate ? Math.round((Date.parse(date) - Date.parse(plan.startDate)) / 86_400_000) + 1 : i + 1;

  days.forEach(({ date, places }, i) => {
    const names = places.map((p) => p.locationName ?? '장소').filter(Boolean);
    const detail = places
      .map((p, n) => `${n + 1}. ${p.locationName ?? '장소'}${p.address ? ` (${p.address})` : ''}${p.memo ? `\n   메모: ${p.memo}` : ''}`)
      .join('\n');
    lines.push(
      'BEGIN:VEVENT',
      // 같은 일정을 다시 내보내도 캘린더가 중복이 아닌 '같은 일정'으로 알아보게 고정 UID
      `UID:planit-${plan.planNum}-${ymd(date)}@planit`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(date)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(date))}`,
      `SUMMARY:${esc(`Day ${dayNo(date, i)} · ${plan.city?.cityName ?? plan.planName} — ${names.slice(0, 3).join(' → ')}${names.length > 3 ? ` 외 ${names.length - 3}곳` : ''}`)}`,
      `DESCRIPTION:${esc(`${detail}\n\n${pageUrl}`)}`,
      ...(places[0]?.address ? [`LOCATION:${esc(places[0].address)}`] : []),
      `URL:${pageUrl}`,
      'END:VEVENT',
    );
  });
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

// 파일 이름에 쓸 수 없는 문자 제거
export const safeFileName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').trim() || 'planit';

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  // 클릭이 내려받기를 시작한 뒤 주소를 해제한다 — 바로 해제하면 일부 브라우저에서 내려받기가 취소된다
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
