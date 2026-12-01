import type { CityDto } from '@/constants/cities';

// 서버 컴포넌트용 도시 목록 조회 — 메인(첫 화면 사진·인기 도시)과 여행지 목록이 같이 쓴다.
// 실패하면 빈 배열 — 각 섹션이 사진 없는 화면·섹션 숨김으로 처리한다
export async function getCities(): Promise<CityDto[]> {
  const nestUrl = process.env.NEXT_PUBLIC_NEST_URL ?? 'http://localhost:3001';
  try {
    const res = await fetch(`${nestUrl}/api/city`, { cache: 'no-store' });
    if (!res.ok) return [];
    return (await res.json()) as CityDto[];
  } catch {
    return [];
  }
}
