import type { Metadata } from "next";
// 한글 글꼴 — 글자 범위별로 나뉜 파일이라 화면에 나온 글자에 필요한 조각만 내려받는다 (전체 파일은 2MB)
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { ThemeProvider } from "@/components/common/ThemeProvider";
import { SnackbarProvider } from "@/components/common/SnackbarProvider";
import QueryProvider from "@/components/common/QueryProvider";
import ServiceWorkerRegister from "@/components/common/ServiceWorkerRegister";

const geistMono = { variable: "" };

// 링크 미리보기(OG)의 상대 경로를 절대 주소로 바꾸는 기준 — 배포 주소가 바뀌면 NEXT_PUBLIC_SITE_URL로 덮는다
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://tripit.up.railway.app";
const SITE_DESCRIPTION = "도시와 날짜를 고르면 날짜별 동선까지 정리해 주는 여행 일정 플래너";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Planit — AI 여행 일정 플래너",
    // 하위 페이지 제목 뒤에 서비스 이름을 붙인다 — 공유 링크·탭에서 출처가 보이게
    template: "%s · Planit",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    siteName: "Planit",
    locale: "ko_KR",
    type: "website",
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
  appleWebApp: { title: "Planit", capable: true, statusBarStyle: "default" },
};

export const viewport = { themeColor: "#2563EB" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className={`${geistMono.variable} antialiased bg-white dark:bg-[#1c1c1e]`}>
        <QueryProvider>
          <ThemeProvider>
            <SnackbarProvider>
              {children}
              <ServiceWorkerRegister />
            </SnackbarProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
