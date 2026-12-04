import type { Metadata } from 'next';
import { InfoPage, InlineLink } from '@/components/info/InfoPage';

export const metadata: Metadata = { title: '자주 묻는 질문 | Planit' };

const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: '로그인하지 않아도 쓸 수 있나요?',
    a: '여행지 검색, 일정 짜기, AI 여행 도우미는 로그인 없이 쓸 수 있어요. 일정을 저장하거나 커뮤니티에 글을 쓰려면 로그인이 필요해요.',
  },
  {
    q: '일정 순서는 어떻게 바꾸나요?',
    a: 'PC에서는 장소 카드를 끌어서 옮기면 돼요. 모바일에서는 카드를 잠깐 길게 누른 뒤 끌어서 옮겨요.',
  },
  {
    q: 'AI가 알려준 정보가 실제와 달라요.',
    a: 'AI가 제공하는 운영 시간·이동 시간·예산은 참고용이에요. 방문이나 예약 전에는 공식 정보를 꼭 확인해 주세요.',
  },
  {
    q: '공항이나 호텔을 일정에 넣고 싶어요.',
    a: '날짜를 고르면 뜨는 "교통편 · 숙소 먼저 정하기"에서 설정하거나, 일정 탭 아래의 설정 버튼으로 나중에 바꿀 수 있어요. 첫날·마지막날 앞뒤에 자동으로 배치돼요.',
  },
  {
    q: '만든 일정을 다른 사람에게 보여줄 수 있나요?',
    a: '일정을 저장할 때 공개로 설정하면 다른 사용자가 보고 복사해 갈 수 있어요. 커뮤니티 글에 일정을 첨부할 수도 있어요.',
  },
  {
    q: '회원 탈퇴는 어떻게 하나요?',
    a: <><InlineLink href="/mypage">마이페이지</InlineLink> 맨 아래 &lsquo;회원 탈퇴&rsquo;에서 직접 할 수 있어요. 이메일로 가입했다면 비밀번호를, 소셜 계정이라면 &lsquo;탈퇴&rsquo;를 입력해 확인해요. 탈퇴하면 일정·대화 기록·게시글이 바로 지워지고 되돌릴 수 없어요.</>,
  },
];

export default function FaqPage() {
  return (
    <InfoPage title="자주 묻는 질문">
      <div className="flex flex-col divide-y divide-gray-100 dark:divide-white/8 border-y border-gray-100 dark:border-white/8">
        {FAQS.map(({ q, a }) => (
          <details key={q} className="group py-4">
            <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-semibold text-gray-900 dark:text-white">
              {q}
              <span className="text-gray-500 transition-transform group-open:rotate-45 text-xl leading-none">+</span>
            </summary>
            <p className="mt-3 text-gray-600 dark:text-white/60">{a}</p>
          </details>
        ))}
      </div>
      <p>찾는 답이 없으면 <InlineLink href="/contact">문의하기</InlineLink>로 알려주세요.</p>
    </InfoPage>
  );
}
