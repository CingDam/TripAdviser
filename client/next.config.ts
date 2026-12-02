import type { NextConfig } from "next";

// 모든 페이지 공통 보안 헤더 — CSP는 지도·인라인 스크립트·외부 이미지 허용 목록 정리가 필요해 따로 다룬다
const SECURITY_HEADERS = [
  // 다른 사이트가 iframe으로 감싸 클릭을 가로채지 못하게(클릭재킹)
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // 외부 링크로 나갈 때 일정 주소(경로) 대신 도메인만 넘긴다
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // 쓰지 않는 기기 권한은 막는다(위치·카메라·마이크 미사용)
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  images: {
    remotePatterns: [
      // Google Places API 사진 URL
      { protocol: "https", hostname: "maps.googleapis.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "streetviewpixels-pa.googleapis.com" },
      // Cloudflare R2 퍼블릭 버킷 — 프로덕션 이미지 업로드 저장소
      { protocol: "https", hostname: "*.r2.dev" },
      { protocol: "https", hostname: "*.pub.cloudflare.com" },
      // Pexels CDN — 도시 대표 이미지
      { protocol: "https", hostname: "images.pexels.com" },
      // 개발 환경 로컬 업로드 — NODE_ENV=development 시 NestJS가 localhost에 파일 저장
      { protocol: "http", hostname: "localhost" },
    ],
  },
};

export default nextConfig;
