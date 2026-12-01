import { Header } from '@/components/common/Header';
import Footer from '@/components/common/Footer';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      {/* 페이지 본문 랜드마크는 레이아웃이 한 번만 둔다 — 각 페이지는 <main>을 쓰지 않는다 */}
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}
