'use client';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import FadeIn from '@/components/common/FadeIn';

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
    a: '해당 날짜에 담은 장소들의 좌표를 분석해 이동 거리가 최소가 되는 순서로 재배치합니다. 장소 사이 거리가 멀면 중간 이동 거점(역)을 자동으로 넣어주고, 숙소는 하루의 시작과 끝에 배치돼요.',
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
    <section className="py-20 bg-[#F8FAFF] dark:bg-[#1c1c1e]">
      <div className="max-w-3xl mx-auto px-4">

        {/* 섹션 헤더 */}
        <FadeIn className="text-center mb-12">
          <p className="text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] mb-2 tracking-widest uppercase">FAQ</p>
          <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white">자주 묻는 질문</h2>
          <p className="text-gray-500 dark:text-white/40 mt-2">궁금한 점이 있으시면 아래에서 확인해보세요</p>
        </FadeIn>

        {/* 아코디언 */}
        <div className="flex flex-col gap-2.5">
          {FAQS.map((faq, i) => {
            const isOpen = openIndex === i;
            return (
              <FadeIn key={i} delay={i * 80}>
              <div
                className={`rounded-2xl border transition-all overflow-hidden
                  ${isOpen
                    ? 'border-[#DBEAFE] bg-[#EFF6FF] dark:border-[#3B82F6]/25 dark:bg-[#1e3a5f]/20'
                    : 'border-gray-100 bg-white dark:border-white/8 dark:bg-[#2c2c2e] hover:border-[#DBEAFE] dark:hover:border-white/14'
                  }`}
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : i)}
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                >
                  <span className={`text-sm font-semibold ${isOpen ? 'text-[#2563EB] dark:text-white' : 'text-gray-800 dark:text-white/70'}`}>
                    {faq.q}
                  </span>
                  <ChevronDown
                    size={18}
                    className={`flex-shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#2563EB] dark:text-[#60A5FA]' : 'text-gray-300 dark:text-white/25'}`}
                  />
                </button>

                {/* 답변 — 높이 애니메이션 */}
                <div
                  className={`px-5 text-sm text-gray-600 dark:text-white/45 leading-relaxed transition-all duration-200 ease-in-out overflow-hidden
                    ${isOpen ? 'max-h-60 pb-4 opacity-100' : 'max-h-0 opacity-0'}`}
                >
                  {faq.a}
                </div>
              </div>
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FAQ;
