'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';

const FAQS = [
  {
    q: 'Planit은 무료로 사용할 수 있나요?',
    a: '기본 기능은 무료로 제공됩니다. AI 플래너 대화, 일정 자동생성, 동선 자동정렬, 지도 검색, 일정 저장까지 모두 무료로 이용하실 수 있어요.',
  },
  {
    q: 'AI 플래너는 무엇을 해주나요?',
    a: '채팅으로 대화하듯 여행을 계획할 수 있어요. 장소 추천, 일정 분석, 예산 추정, 날씨 조회, 두 장소 비교까지 답변해드립니다. "3박4일 오사카" 처럼 요청하면 날짜별 일정 전체를 한 번에 만들어드려요.',
  },
  {
    q: 'AI 자동 정렬은 어떻게 작동하나요?',
    a: '그날 담은 장소의 위치와 종류를 보고 오전·점심·오후·저녁 시간대를 정한 뒤, 이동이 짧아지는 순서로 다시 배치해요. 장소 사이는 걸어갈지 전철·버스를 탈지 함께 표시하고, 숙소는 하루의 시작과 끝에 둬요. \'AI로 채우기\'나 챗봇으로 일정을 만들면 먼 구간에 내릴 역도 넣어 줘요.',
  },
  {
    q: '일정을 저장하고 공유할 수 있나요?',
    a: '회원가입 후 일정을 저장하고 언제든 다시 열어 수정할 수 있어요. 커뮤니티에 일정을 공유하면 다른 여행자들과 댓글로 의견을 나눌 수 있습니다.',
  },
  {
    q: '꼭 가고 싶은 장소를 일정에 넣을 수 있나요?',
    a: '네. AI에게 요청할 때 가고 싶은 장소를 말씀하시면 해당 장소를 반드시 포함해 일정을 구성합니다. 직접 검색해 담은 장소도 자동 정렬 시 그대로 유지돼요.',
  },
  {
    q: '어떤 나라/도시를 지원하나요?',
    a: 'Google Maps가 지원하는 전 세계 모든 도시를 검색하고 일정을 만들 수 있어요. 검색창에 도시 이름을 입력하면 해당 지역의 관광지, 식당, 카페 등을 바로 불러옵니다.',
  },
  {
    q: '모바일에서도 사용할 수 있나요?',
    a: 'PC와 모바일 모두 지원합니다. 모바일에서는 하단 탭으로 검색·일정·지도를 전환하며 사용하실 수 있어요.',
  },
  {
    q: '로그인은 어떤 방식으로 하나요?',
    a: '이메일 회원가입(인증코드 확인)과 Google · Kakao · Naver 소셜 로그인을 지원합니다. 마이페이지에서 기존 계정에 소셜 계정을 추가로 연동할 수도 있어요.',
  },
];

const FAQ = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section className="py-20 bg-[#F6F8FB] dark:bg-[#252527]">
      <div className="max-w-7xl mx-auto px-4 grid lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] gap-10 lg:gap-16">
        <div className="lg:sticky lg:top-28 self-start">
          <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#0f172a] dark:text-white">자주 묻는 질문</h2>
          <p className="mt-3 text-[#0f172a]/65 dark:text-white/55 break-keep">
            찾는 답이 없으면{' '}
            <Link href="/contact" className="font-semibold text-[#2563EB] dark:text-[#60A5FA] underline-offset-4 hover:underline">문의하기</Link>
            로 알려주세요.
          </p>
        </div>

        {/* 아코디언 — 줄 단위 구분선 */}
        <ul className="divide-y divide-[#0f172a]/10 dark:divide-white/10 border-y border-[#0f172a]/10 dark:border-white/10">
          {FAQS.map((faq, i) => {
            const isOpen = openIndex === i;
            const panelId = `faq-panel-${i}`;
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : i)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full flex items-center justify-between gap-6 py-5 text-left cursor-pointer group"
                >
                  <span className={`text-base md:text-lg font-semibold transition-colors ${isOpen ? 'text-[#2563EB] dark:text-[#93C5FD]' : 'text-[#0f172a] dark:text-white/90 group-hover:text-[#2563EB] dark:group-hover:text-[#93C5FD]'}`}>
                    {faq.q}
                  </span>
                  <ChevronDown
                    size={20}
                    aria-hidden
                    className={`flex-shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#2563EB] dark:text-[#60A5FA]' : 'text-[#0f172a]/45 dark:text-white/45'}`}
                  />
                </button>

                {/* 답변 — 높이 애니메이션 */}
                <div
                  id={panelId}
                  role="region"
                  aria-hidden={!isOpen}
                  className={`select-text max-w-[65ch] text-[15px] text-[#0f172a]/70 dark:text-white/60 leading-relaxed break-keep transition-[max-height,padding,opacity] motion-reduce:transition-opacity duration-200 ease-in-out overflow-hidden
                    ${isOpen ? 'max-h-72 pb-6 opacity-100' : 'max-h-0 opacity-0'}`}
                >
                  {faq.a}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default FAQ;
