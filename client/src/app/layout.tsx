import type { Metadata } from "next";
// 한글 글꼴 — 자주 쓰는 한글 2,350자(KS X 1001)+영문·숫자를 굵기별 한 파일(약 270KB)로 받는다.
// 글자 범위별 조각(dynamic-subset)은 처음 나오는 글자마다 조각을 새로 받아, 받는 동안 입력창·답변 글자가
// 기본 글꼴(맑은 고딕 등)로 섞여 보였다. 전체 가변 글꼴(2MB)보다 가볍고, 쓰는 굵기 파일만 내려받는다
import "pretendard/dist/web/static/pretendard-subset.css";
import "./globals.css";
import { ThemeProvider, THEME_INIT_SCRIPT } from "@/components/common/ThemeProvider";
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
    // suppressHydrationWarning — 아래 스크립트가 그리기 전에 html에 dark 클래스를 붙여 서버 HTML과 달라진다
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 테마를 첫 화면 전에 적용 — 기기 설정(또는 직접 고른 값)대로, 흰 화면 번쩍임 없이 */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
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
