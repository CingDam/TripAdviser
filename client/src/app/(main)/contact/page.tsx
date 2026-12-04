import type { Metadata } from 'next';
import { InfoPage, Section, Bullets, InlineLink, CONTACT_URL } from '@/components/info/InfoPage';

export const metadata: Metadata = { title: '문의하기 | Planit' };

export default function ContactPage() {
  return (
    <InfoPage title="문의하기" description="버그 제보, 기능 제안, 계정 관련 요청을 받고 있어요">
      <Section title="문의 방법">
        <p>
          <a href={CONTACT_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline">
            GitHub Issues
          </a>
          에 새 이슈를 남겨 주세요. 확인 후 답변드려요.
        </p>
        <Bullets
          items={[
            '버그 제보: 사용한 기기·브라우저, 어떤 화면에서 무엇을 했는지 적어 주시면 빨리 확인할 수 있어요.',
            '회원 탈퇴는 마이페이지 맨 아래에서 직접 할 수 있어요.',
            '개인정보 요청: 이슈는 공개되니 이메일 주소 등 개인정보는 적지 마시고, 가입한 닉네임만 남겨 주세요.',
          ]}
        />
      </Section>
      <p>
        자주 묻는 질문은 <InlineLink href="/faq">FAQ</InlineLink>에서 먼저 확인해 보세요.
      </p>
    </InfoPage>
  );
}
