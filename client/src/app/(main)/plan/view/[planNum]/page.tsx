import type { Metadata } from 'next';
import PlanViewReadonlyClient from '@/components/plans/PlanViewReadonlyClient';
import { getPublicPlanMeta, planSummary } from '@/lib/publicMeta';

type Params = { params: Promise<{ planNum: string }> };

// 공유 링크 미리보기 — 제목은 일정 이름, 설명은 '도시 · N박 M일 · 장소 N곳'. 이미지는 같은 폴더의 opengraph-image
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { planNum } = await params;
  const plan = await getPublicPlanMeta(Number(planNum));
  if (!plan) return { title: '여행 일정' };

  const description = `${planSummary(plan)} — ${plan.user.name}님이 Planit으로 만든 여행 일정`;
  return {
    title: plan.planName,
    description,
    openGraph: { title: plan.planName, description, type: 'article' },
  };
}

export default async function PlanViewPage({ params }: Params) {
  const { planNum } = await params;
  return <PlanViewReadonlyClient planNum={Number(planNum)} />;
}
