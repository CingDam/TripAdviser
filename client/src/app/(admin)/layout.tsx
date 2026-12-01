import { Header } from '@/components/common/Header';
import AdminGate from '@/components/admin/AdminGate';
import AdminSidebar from '@/components/admin/AdminSidebar';

// 관리자 레이아웃 — Footer는 제외한다 (운영 화면에 마케팅 푸터가 섞이지 않도록)
// AdminGate를 각 page가 아닌 레이아웃에 두는 이유 — 페이지를 옮길 때마다 게이트가
// 재마운트되면 권한이 캐시돼 있는데도 스켈레톤이 매번 깜빡인다
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#F8FAFF] dark:bg-[#1c1c1e]">
        <AdminGate>
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 md:flex-row md:gap-8 md:py-8">
            <AdminSidebar />
            <div className="select-text min-w-0 flex-1">{children}</div>
          </div>
        </AdminGate>
      </main>
    </>
  );
}
