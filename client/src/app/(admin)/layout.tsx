import { Header } from '@/components/common/Header';

// 관리자 레이아웃 — Footer는 제외한다 (운영 화면에 마케팅 푸터가 섞이지 않도록)
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#F8FAFF] dark:bg-[#1c1c1e]">{children}</main>
    </>
  );
}
