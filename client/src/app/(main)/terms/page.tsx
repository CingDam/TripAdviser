import type { Metadata } from 'next';
import { InfoPage, Section, Bullets, InlineLink, POLICY_EFFECTIVE_DATE } from '@/components/info/InfoPage';

export const metadata: Metadata = { title: '서비스 이용약관 | Planit' };

export default function TermsPage() {
  return (
    <InfoPage eyebrow="Terms" title="서비스 이용약관" description={`시행일: ${POLICY_EFFECTIVE_DATE}`}>
      <Section title="제1조 (목적)">
        <p>이 약관은 Planit(이하 &lsquo;서비스&rsquo;)의 이용 조건과 절차, 이용자와 서비스의 권리·의무를 정합니다.</p>
      </Section>

      <Section title="제2조 (서비스 내용)">
        <Bullets
          items={[
            '여행지 검색과 지도 기반 여행 일정 작성·저장·공유',
            'AI 여행 도우미(장소 추천, 일정 자동 생성, 동선 정렬)',
            '커뮤니티 게시판, 장소 리뷰, 실시간 채팅',
          ]}
        />
        <p>서비스는 운영상 필요에 따라 기능을 추가·변경·중단할 수 있습니다.</p>
      </Section>

      <Section title="제3조 (회원가입과 계정)">
        <p>
          이용자는 이메일 인증 또는 소셜 로그인으로 가입할 수 있습니다. 계정 정보를 안전하게 관리할 책임은 이용자에게 있으며,
          타인의 정보를 도용해 가입해서는 안 됩니다.
        </p>
      </Section>

      <Section title="제4조 (이용자의 의무)">
        <p>이용자는 다음 행위를 해서는 안 됩니다.</p>
        <Bullets
          items={[
            '타인의 권리(저작권·초상권·명예 등)를 침해하는 게시물 작성',
            '욕설, 혐오 표현, 음란물, 광고·스팸 게시',
            '자동화 수단 등으로 서비스에 과도한 요청을 보내 운영을 방해하는 행위',
            '법령이나 공공질서에 어긋나는 행위',
          ]}
        />
      </Section>

      <Section title="제5조 (게시물 관리와 이용 제한)">
        <p>
          위 의무를 어긴 게시물은 신고 또는 운영자 판단으로 숨기거나 삭제할 수 있으며, 위반 정도에 따라 계정 이용을 일정 기간 제한할 수 있습니다.
          게시물의 저작권은 작성자에게 있습니다.
        </p>
      </Section>

      <Section title="제6조 (AI 기능 이용 시 유의사항)">
        <p>
          AI가 제공하는 장소 정보·운영 시간·이동 시간·예산은 참고용이며 실제와 다를 수 있습니다. 예약이나 방문 전에는 공식 정보를 직접 확인해 주세요.
        </p>
      </Section>

      <Section title="제7조 (책임의 제한)">
        <p>
          서비스는 무료로 제공되며, 천재지변이나 외부 서비스(지도·AI·호스팅) 장애 등 서비스가 통제할 수 없는 사유로 생긴 손해에는 책임을 지지 않습니다.
        </p>
      </Section>

      <Section title="제8조 (약관의 변경)">
        <p>약관을 변경하면 시행일 전에 <InlineLink href="/notice">공지사항</InlineLink>으로 알립니다.</p>
      </Section>
    </InfoPage>
  );
}
