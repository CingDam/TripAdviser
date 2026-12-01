// 첫 화면의 일정 화면 모형 — 실제 일정 페이지의 구성(날짜 탭·시간대 순서·이동수단·지도 핀·챗봇 제안)을
// 정적 HTML로 축소해 보여준다. 스크린샷 이미지 대신 HTML이라 다크모드·해상도에 그대로 맞는다.

type Stop =
  | { kind: 'place'; no: number; time: string; name: string; tag: string }
  | { kind: 'move'; mode: '도보' | '전철' | '버스'; text: string };

// 하루 일정 예시 — 아사쿠사 → 우에노 → 아키하바라 (실제 이동수단 기준)
const DAY: Stop[] = [
  { kind: 'place', no: 1, time: '09:30', name: '센소지', tag: '관광지' },
  { kind: 'move', mode: '도보', text: '6분' },
  { kind: 'place', no: 2, time: '11:00', name: '아사쿠사 규카츠', tag: '점심' },
  { kind: 'move', mode: '전철', text: '긴자선 · 아사쿠사 → 우에노 5분' },
  { kind: 'place', no: 3, time: '13:30', name: '우에노 공원', tag: '공원' },
  { kind: 'move', mode: '전철', text: 'JR 야마노테선 · 우에노 → 아키하바라 4분' },
  { kind: 'place', no: 4, time: '16:00', name: '아키하바라 전자상가', tag: '쇼핑' },
];

const MODE_STYLE: Record<'도보' | '전철' | '버스', string> = {
  도보: 'bg-[#ECFDF5] text-[#047857] dark:bg-emerald-500/15 dark:text-emerald-300',
  전철: 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]',
  버스: 'bg-[#FFF7ED] text-[#C2410C] dark:bg-orange-500/15 dark:text-orange-300',
};

// 지도 위 핀 위치(%) — DAY의 장소 순서와 같다
const PINS = [
  { no: 1, x: 78, y: 26 },
  { no: 2, x: 68, y: 38 },
  { no: 3, x: 42, y: 46 },
  { no: 4, x: 20, y: 68 },
];

const PlanPreview = () => (
  <div
    role="img"
    aria-label="일정 화면 예시: 도쿄 1일차, 센소지에서 아키하바라까지 네 곳을 시간 순서로 정렬하고 구간마다 도보·전철 이동을 표시한 모습"
    className="relative"
  >
    <div className="rounded-3xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-[#2c2c2e] shadow-xl shadow-[#2563EB]/[0.06] dark:shadow-black/30 overflow-hidden">
      {/* 상단: 일정 제목 + 날짜 탭 */}
      <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#DBEAFE]/60 dark:border-white/8">
        <div className="min-w-0">
          <p className="text-sm font-bold truncate">도쿄 3박 4일</p>
          <p className="text-xs text-[#0f172a]/45 dark:text-white/40">3월 14일 – 3월 17일</p>
        </div>
        <div className="flex gap-1 text-xs font-semibold shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white">1일차</span>
          <span className="px-2.5 py-1 rounded-lg text-[#0f172a]/45 dark:text-white/40">2일차</span>
          <span className="hidden sm:inline px-2.5 py-1 rounded-lg text-[#0f172a]/45 dark:text-white/40">3일차</span>
        </div>
      </div>

      <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* 일정 목록 */}
        <ol className="px-4 py-4 flex flex-col gap-1.5">
          {DAY.map((s, i) =>
            s.kind === 'place' ? (
              <li
                key={i}
                className="flex items-center gap-3 rounded-xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#343436] px-3 py-2.5"
              >
                <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {s.no}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{s.name}</p>
                  <p className="text-[11px] text-[#0f172a]/45 dark:text-white/40">{s.tag}</p>
                </div>
                <span className="text-xs font-medium tabular-nums text-[#0f172a]/55 dark:text-white/50">{s.time}</span>
              </li>
            ) : (
              <li key={i} className="flex items-center gap-2 pl-4 py-0.5">
                <span className="w-px h-4 bg-[#DBEAFE] dark:bg-white/10 mx-[7px]" />
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${MODE_STYLE[s.mode]}`}>{s.mode}</span>
                <span className="text-[11px] text-[#0f172a]/50 dark:text-white/45 truncate">{s.text}</span>
              </li>
            ),
          )}
        </ol>

        {/* 지도 — 좁은 화면에선 목록 아래로 */}
        <div className="relative min-h-[200px] bg-[#EEF3F8] dark:bg-[#26282c] border-t sm:border-t-0 sm:border-l border-[#DBEAFE]/60 dark:border-white/8 overflow-hidden">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden>
            {/* 강·도로 */}
            <path d="M88 0 C80 30 92 55 84 100" stroke="#BFDBFE" strokeWidth="5" fill="none" className="dark:stroke-[#1e3a5f]" />
            <path d="M0 58 L100 50" stroke="#fff" strokeWidth="2.2" className="dark:stroke-white/10" />
            <path d="M0 22 L100 30" stroke="#fff" strokeWidth="1.6" className="dark:stroke-white/10" />
            <path d="M36 0 L40 100" stroke="#fff" strokeWidth="1.6" className="dark:stroke-white/10" />
            <path d="M62 0 L58 100" stroke="#fff" strokeWidth="1.2" className="dark:stroke-white/10" />
            {/* 이동 경로 */}
            <polyline
              points={PINS.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#2563EB"
              strokeWidth="1.4"
              strokeDasharray="3 2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {PINS.map((p) => (
            <span
              key={p.no}
              className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center ring-4 ring-white dark:ring-[#26282c] shadow-md"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {p.no}
            </span>
          ))}
        </div>
      </div>
    </div>

    {/* 챗봇 제안 카드 — 넓은 화면에서만 모형 위에 겹친다 */}
    <div className="hidden md:block absolute -bottom-6 -right-4 w-60 rounded-2xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-[#343436] shadow-lg shadow-black/[0.06] p-4">
      <p className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">AI 챗봇</p>
      <p className="mt-1 text-sm leading-snug">아키하바라 근처 저녁 식당 3곳을 찾았어요. 동선 끝에 붙일까요?</p>
      <span className="mt-3 inline-flex px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold">3곳 추가</span>
    </div>
  </div>
);

export default PlanPreview;
