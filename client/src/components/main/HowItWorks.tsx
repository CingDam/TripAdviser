import { Search, ArrowDownUp, MessageCircle } from 'lucide-react';
import type { ReactNode } from 'react';

// 메인 두 번째 화면 — 일정을 만드는 세 단계를 실제 화면 조각과 함께 보여준다.
// 각 조각은 실제 컴포넌트의 축소판(정적 HTML)이다.

const SearchFragment = () => (
  <div className="flex flex-col gap-2">
    <div className="flex items-center gap-2 rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-[#343436] px-3 py-2 text-sm">
      <Search size={14} className="text-[#0f172a]/40 dark:text-white/40" />
      <span>시즈오카 장어덮밥</span>
    </div>
    {['아오이 장어', '우나기 이시하라'].map((name, i) => (
      <div key={name} className="flex items-center justify-between rounded-xl bg-[#F8FAFF] dark:bg-white/5 px-3 py-2 text-sm">
        <span className="truncate">{name}</span>
        <span className={`text-xs font-semibold ${i === 0 ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[#0f172a]/40 dark:text-white/40'}`}>
          {i === 0 ? '담김' : '+ 담기'}
        </span>
      </div>
    ))}
  </div>
);

const SortFragment = () => (
  <div className="flex flex-col gap-1.5 text-sm">
    {[
      ['오전', '슨푸성 공원'],
      ['점심', '아오이 장어'],
      ['오후', '니혼다이라 전망대'],
    ].map(([slot, name]) => (
      <div key={name} className="flex items-center gap-2.5 rounded-xl bg-[#F8FAFF] dark:bg-white/5 px-3 py-2">
        <span className="text-[11px] font-semibold w-8 text-[#0f172a]/45 dark:text-white/45">{slot}</span>
        <span className="truncate">{name}</span>
      </div>
    ))}
    <span className="self-start mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]">
      버스 · 니혼다이라 방면 약 40분
    </span>
  </div>
);

const ChatFragment = () => (
  <div className="flex flex-col gap-2 text-sm">
    <p className="self-end max-w-[85%] rounded-2xl rounded-br-md bg-[#2563EB] text-white px-3 py-2">
      둘째 날 오후 비 오면 갈 만한 곳 넣어줘
    </p>
    <p className="max-w-[90%] rounded-2xl rounded-bl-md bg-[#F8FAFF] dark:bg-white/5 px-3 py-2">
      실내 장소 2곳을 오후 일정에 맞춰 찾았어요.
    </p>
  </div>
);

const STEPS: { icon: ReactNode; title: string; body: string; fragment: ReactNode }[] = [
  {
    icon: <Search size={16} />,
    title: '지도에서 장소 담기',
    body: '도시 안에서 검색하고 카테고리로 좁혀, 가고 싶은 곳을 날짜에 담아요.',
    fragment: <SearchFragment />,
  },
  {
    icon: <ArrowDownUp size={16} />,
    title: '하루 동선 자동 정렬',
    body: '오전·점심·오후 순서로 정렬하고, 장소 사이 이동은 실제 노선으로 붙여요.',
    fragment: <SortFragment />,
  },
  {
    icon: <MessageCircle size={16} />,
    title: '챗봇에게 바로 부탁',
    body: '조건을 말하면 장소를 찾아 일정에 넣을지 먼저 물어봐요.',
    fragment: <ChatFragment />,
  },
];

const HowItWorks = () => (
  <section className="py-20 bg-white dark:bg-[#1c1c1e]">
    <div className="max-w-7xl mx-auto px-4">
      <h2 className="text-3xl font-extrabold text-[#0f172a] dark:text-white">일정은 이렇게 만들어져요</h2>
      <p className="text-[#0f172a]/50 dark:text-white/40 mt-2">담고, 정렬하고, 부탁하면 끝이에요</p>

      <ol className="mt-10 grid md:grid-cols-3 gap-4">
        {STEPS.map((s, i) => (
          <li
            key={s.title}
            className="rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-5 flex flex-col gap-4"
          >
            <div className="min-h-[148px]">{s.fragment}</div>
            <div className="pt-4 border-t border-[#DBEAFE]/50 dark:border-white/8">
              <p className="flex items-center gap-2 font-bold text-[#0f172a] dark:text-white">
                <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center">
                  {s.icon}
                </span>
                {i + 1}. {s.title}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#0f172a]/55 dark:text-white/50">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  </section>
);

export default HowItWorks;
