import type { MetadataRoute } from 'next';

// 홈 화면에 추가했을 때의 앱 정보 — 여행지에서 앱처럼 열고, 열어 둔 공개 일정은 인터넷 없이도 보이게(sw.js)
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Planit — 여행 일정 플래너',
    short_name: 'Planit',
    description: '도시와 날짜를 고르면 날짜별 동선까지 정리해 주는 여행 일정 플래너',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#2563EB',
    lang: 'ko',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
