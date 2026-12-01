import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
// 한글 글꼴 — 글자 범위별로 나뉜 파일이라 화면에 나온 글자에 필요한 조각만 내려받는다 (전체 파일은 2MB)
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { ThemeProvider } from "@/components/common/ThemeProvider";
import { SnackbarProvider } from "@/components/common/SnackbarProvider";
import QueryProvider from "@/components/common/QueryProvider";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Planit — AI 여행 일정 플래너",
  description: "도시와 날짜를 고르면 날짜별 동선까지 정리해 주는 여행 일정 플래너",
};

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
            </SnackbarProvider>
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
