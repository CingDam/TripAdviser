// 링크 미리보기(generateMetadata·opengraph-image)용 서버 조회.
// 실패하면 null — 미리보기는 사이트 기본값으로 떨어지고 페이지 자체는 그대로 열린다
const NEST_URL = process.env.NEXT_PUBLIC_NEST_URL ?? 'http://localhost:3001';
// 같은 링크를 여러 메신저가 연달아 긁어가도 Nest를 매번 부르지 않게 5분 캐시
const REVALIDATE_SEC = 300;

export interface PublicPlanMeta {
  planNum: number;
  planName: string;
  startDate: string | null;
  endDate: string | null;
  user: { name: string };
  city: { cityName: string; country: string; imageUrl: string | null } | null;
  dayPlans: { dayPlanNum: number; planDate: string }[];
}

export interface PostMeta {
  title: string;
  excerpt: string;
  cityName: string | null;
  imageUrl: string | null;
  authorName: string;
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${NEST_URL}/api${path}`, { next: { revalidate: REVALIDATE_SEC } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

// 비공개 일정은 Nest가 403 → null — 제목조차 미리보기에 드러나지 않는다
export const getPublicPlanMeta = (planNum: number) => getJson<PublicPlanMeta>(`/plan/public/${planNum}`);
export const getPostMeta = (id: number) => getJson<PostMeta>(`/community/${id}/meta`);

// '3박 4일' — 날짜가 없으면 null
export function nightsDays(start: string | null, end: string | null): string | null {
  if (!start || !end) return null;
  const DAY_MS = 86_400_000;
  const days = Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1;
  if (!Number.isFinite(days) || days < 1) return null;
  return days === 1 ? '당일치기' : `${days - 1}박 ${days}일`;
}

// 일정 한 줄 요약 — '시즈오카 · 3박 4일 · 장소 12곳'
export function planSummary(plan: PublicPlanMeta): string {
  return [plan.city?.cityName, nightsDays(plan.startDate, plan.endDate), `장소 ${plan.dayPlans.length}곳`]
    .filter(Boolean)
    .join(' · ');
}
