import type { Metadata } from 'next';
import { InfoPage, Section, Bullets, InlineLink, PRIVACY_EFFECTIVE_DATE } from '@/components/info/InfoPage';

export const metadata: Metadata = { title: '개인정보 처리방침 | Planit' };

export default function PrivacyPage() {
  return (
    <InfoPage title="개인정보 처리방침" description={`시행일: ${PRIVACY_EFFECTIVE_DATE}`}>
      <p>
        Planit(이하 &lsquo;서비스&rsquo;)은 이용자의 개인정보를 소중히 다루며, 「개인정보 보호법」 등 관련 법령을 지킵니다.
        이 방침은 서비스가 어떤 정보를 왜 수집하고 어떻게 보관·파기하는지 안내합니다.
      </p>

      <Section title="1. 수집하는 개인정보 항목">
        <Bullets
          items={[
            <><b>이메일 회원가입</b>: 이메일, 비밀번호(암호화 저장), 닉네임</>,
            <><b>소셜 로그인(Google·Kakao·Naver)</b>: 각 서비스가 제공하는 회원 식별값, 이메일(제공 동의 시), 닉네임·프로필 이미지</>,
            <><b>서비스 이용 중 생성되는 정보</b>: 여행 일정(도시·날짜·장소), 커뮤니티 게시글·댓글·첨부 이미지, 장소 리뷰, 채팅 메시지, 신고 내역</>,
            <><b>AI 여행 도우미 이용 시</b>: 입력한 질문과 현재 일정 정보, 로그인한 경우 저장한 일정별 대화 기록(질문과 답변)</>,
            <><b>자동 수집</b>: 접속 IP(요청 횟수 제한 목적), 서비스 이용 기록</>,
          ]}
        />
      </Section>

      <Section title="2. 수집·이용 목적">
        <Bullets
          items={[
            '회원 식별, 로그인 및 이메일 인증',
            '여행 일정 작성·저장·공유, 커뮤니티·리뷰·채팅 기능 제공',
            'AI 장소 추천·일정 생성·동선 정렬',
            '부정 이용 방지(요청 횟수 제한, 신고 처리, 이용 제한)',
          ]}
        />
      </Section>

      <Section title="3. 보유 및 이용 기간">
        <p>
          개인정보는 회원 탈퇴 시까지 보유하며, 탈퇴하면 지체 없이 파기합니다.
          AI 여행 도우미 대화 기록은 일정마다 최근 30개까지 보관하고, 그 일정을 지우거나 탈퇴하면 함께 삭제합니다. 단, 관련 법령에 따라 보관이 필요한 정보는 해당 기간 동안 보관합니다.
          접속 IP는 요청 횟수 제한을 위해 최대 1분간 임시로 사용되고 별도로 저장하지 않습니다.
          AI 여행 도우미의 질문과 처리 기록(사용한 기능, 응답 요약)은 품질 개선을 위해 30일간 보관한 뒤 자동 삭제합니다. 이 기록에는 계정 정보가 포함되지 않습니다.
        </p>
      </Section>

      <Section title="4. 개인정보 처리 위탁 및 국외 이전">
        <p>서비스 운영을 위해 아래 외부 서비스를 이용하며, 이 과정에서 정보가 해외 서버에 저장·처리될 수 있습니다.</p>
        <Bullets
          items={[
            'Railway — 서비스 서버·데이터베이스 호스팅',
            'MongoDB Atlas — 채팅 메시지 저장',
            'Cloudflare R2 — 게시글·리뷰 첨부 이미지 저장',
            'Brevo — 이메일 인증 메일 발송',
            'Google(Gemini API, Maps Platform) — AI 기능 처리, 지도·장소 검색',
            'Google·Kakao·Naver — 소셜 로그인 인증',
          ]}
        />
      </Section>

      <Section title="5. 개인정보의 파기">
        <p>보유 기간이 끝나거나 처리 목적이 달성된 정보는 복구할 수 없는 방법으로 지체 없이 삭제합니다.</p>
      </Section>

      <Section title="6. 이용자의 권리">
        <p>
          이용자는 언제든지 자신의 개인정보 열람·정정·삭제·처리 정지를 요청할 수 있습니다. 닉네임과 프로필은 마이페이지에서 직접 수정할 수 있고,
          회원 탈퇴는 마이페이지에서 직접 할 수 있고, 그 밖의 요청은 <InlineLink href="/contact">문의하기</InlineLink>로 접수해 주세요.
        </p>
      </Section>

      <Section title="7. 브라우저 저장소 사용">
        <p>
          서비스는 로그인 상태 유지, 다크 모드 설정, 작성 중인 AI 대화를 위해 브라우저 저장소(localStorage·sessionStorage)를 사용합니다.
          광고·행태 분석용 추적 도구는 사용하지 않습니다.
        </p>
      </Section>

      <Section title="8. 문의처">
        <p>개인정보 관련 문의는 <InlineLink href="/contact">문의하기</InlineLink>로 보내 주세요.</p>
      </Section>
    </InfoPage>
  );
}
