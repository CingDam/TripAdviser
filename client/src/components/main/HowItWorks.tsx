import { Search, Sparkles, MessageCircle, Plus, Footprints, Bus, Check } from 'lucide-react';
import HowItWorksScroll, { type Step } from './HowItWorksScroll';

// 메인 두 번째 화면 — 일정을 만드는 세 단계를 실제 화면 조각과 함께 보여준다.
// 각 조각은 일정 페이지 실제 UI의 축소판이다 — 문구·버튼 이름을 실제 화면과 맞춘다
// (검색 탭의 카테고리·'일정추가', 일정 카드의 시간대 배지·'다음까지' 줄, 챗봇 제안 카드의 'N개 추가')

const chip = 'text-[11px] font-semibold px-2 py-0.5 rounded-full';

const SearchFragment = () => (
  <div className="flex flex-col gap-2 text-sm">
    <div className="flex items-center gap-2 rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-[#343436] px-3 py-2">
      <Search size={14} className="text-[#0f172a]/65 dark:text-white/55" />
      <span>시즈오카 장어</span>
    </div>
    <div className="flex gap-1.5">
      <span className={`${chip} border border-[#DBEAFE] dark:border-white/10 text-[#0f172a]/65 dark:text-white/60`}>관광지</span>
      <span className={`${chip} bg-[#2563EB] text-white`}>식당</span>
      <span className={`${chip} border border-[#DBEAFE] dark:border-white/10 text-[#0f172a]/65 dark:text-white/60`}>카페</span>
    </div>
    {['아오이 장어', '우나기 이시하라'].map((name) => (
      <div key={name} className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFF] dark:bg-white/5 px-3 py-2">
        <span className="truncate">{name}</span>
        <span className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#0f172a] text-white dark:bg-white/10">
          <Plus size={10} />
          일정추가
        </span>
      </div>
    ))}
  </div>
);

const SORTED = [
  { slot: '오전', name: '슨푸성 공원', next: { Icon: Footprints, text: '다음까지 도보 약 9분' } },
  { slot: '점심', name: '아오이 장어', next: { Icon: Bus, text: '다음까지 버스 · 약 7.8km' } },
  { slot: '오후', name: '니혼다이라 전망대', next: null },
];

const SortFragment = () => (
  <div className="flex flex-col gap-1 text-sm">
    {SORTED.map(({ slot, name, next }) => (
      <div key={name}>
        <div className="flex items-center gap-2 rounded-xl bg-[#F8FAFF] dark:bg-white/5 px-3 py-2">
          <span className="truncate flex-1">{name}</span>
          <span className={`${chip} bg-[#DBEAFE] text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]`}>{slot}</span>
        </div>
        {next && (
          <p className="flex items-center gap-1 pl-3 py-1 text-[11px] text-[#0f172a]/60 dark:text-white/55">
            <next.Icon size={11} />
            {next.text}
          </p>
        )}
      </div>
    ))}
  </div>
);

const ChatFragment = () => (
  <div className="flex flex-col gap-2 text-sm">
    <p className="self-end max-w-[85%] rounded-2xl rounded-br-md bg-[#2563EB] text-white px-3 py-2">
      Day 2 오후에 갈 실내 카페 찾아줘
    </p>
    <div className="rounded-2xl border border-[#DBEAFE] dark:border-white/10 p-3 flex flex-col gap-1.5">
      <p className="text-[11px] font-semibold text-[#0f172a]/60 dark:text-white/55">추가할 장소 (2/2)</p>
      {['카페 하나', '카페 둘'].map((n) => (
        <p key={n} className="flex items-center gap-1.5">
          <Check size={12} className="text-[#2563EB] dark:text-[#60A5FA]" />
          {n}
        </p>
      ))}
      <span className="self-end mt-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-[#2563EB] text-white">2개 추가</span>
    </div>
  </div>
);

const STEPS: Step[] = [
  {
    icon: <Search size={16} />,
    title: '검색해서 날짜에 추가',
    body: '여행 도시 안에서 검색하고 관광지·식당·카페로 좁혀, 고른 Day에 바로 추가해요.',
    fragment: <SearchFragment />,
  },
  {
    icon: <Sparkles size={16} />,
    title: 'AI 자동 정렬',
    body: '버튼 한 번이면 오전·점심·오후·저녁 시간대에 맞춰 순서를 정하고, 장소 사이 이동수단을 표시해요.',
    fragment: <SortFragment />,
  },
  {
    icon: <MessageCircle size={16} />,
    title: '챗봇에게 부탁',
    body: '조건을 말하면 장소를 찾아 제안해요. 고른 장소만 원하는 날에 추가되고 다시 정렬돼요.',
    fragment: <ChatFragment />,
  },
];

const HowItWorks = () => (
  <section className="py-20 bg-[#F6F8FB] dark:bg-[#252527]">
    <div className="max-w-7xl mx-auto px-4">
      <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">일정은 이렇게 만들어져요</h2>
      <p className="text-[#0f172a]/65 dark:text-white/55 mt-2">추가하고, 정렬하고, 부탁하면 끝이에요</p>

      {/* 넓은 화면: 스크롤하며 단계별로 바뀌는 일정 화면 */}
      <div className="hidden lg:block mt-6">
        <HowItWorksScroll steps={STEPS} />
      </div>

      {/* 좁은 화면: 세 장의 카드 */}
      <ol className="lg:hidden mt-10 grid md:grid-cols-3 gap-4">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className="rounded-3xl bg-white dark:bg-[#2c2c2e] p-6 flex flex-col gap-5"
          >
            {/* 화면 조각은 그림 역할 — 설명은 아래 제목·본문이 맡는다 */}
            <div className="min-h-[172px]" aria-hidden>{s.fragment}</div>
            <div className="mt-auto pt-4 border-t border-[#DBEAFE]/50 dark:border-white/8">
              <h3 className="flex items-center gap-2 font-bold text-[#0f172a] dark:text-white">
                <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center">
                  {s.icon}
                </span>
                {i + 1}. {s.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#0f172a]/65 dark:text-white/55">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  </section>
);

export default HowItWorks;
