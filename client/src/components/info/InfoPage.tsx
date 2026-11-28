import Link from 'next/link';

// 약관·개인정보·FAQ·공지·문의 등 텍스트 위주 안내 페이지 공통 레이아웃
export const InfoPage = ({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) => (
  <main className="min-h-screen bg-white dark:bg-[#1c1c1e]">
    <div className="max-w-3xl mx-auto px-4 py-16">
      <div className="mb-10">
        <p className="text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] mb-2 tracking-widest uppercase">{eyebrow}</p>
        <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white">{title}</h1>
        {description && <p className="text-gray-500 dark:text-white/40 mt-2">{description}</p>}
      </div>
      <div className="flex flex-col gap-8 text-[15px] leading-relaxed text-gray-700 dark:text-white/70">{children}</div>
    </div>
  </main>
);

export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section>
    <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-3">{title}</h2>
    <div className="flex flex-col gap-2">{children}</div>
  </section>
);

export const Bullets = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="list-disc pl-5 flex flex-col gap-1.5">
    {items.map((item, i) => <li key={i}>{item}</li>)}
  </ul>
);

export const InlineLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline">{children}</Link>
);

// 문의 창구 — 운영 메일이 정해지기 전까지 공개 저장소의 GitHub Issues로 받는다
export const CONTACT_URL = 'https://github.com/CingDam/TripAdviser/issues';
// 약관·처리방침 시행일
export const POLICY_EFFECTIVE_DATE = '2026년 11월 28일';
