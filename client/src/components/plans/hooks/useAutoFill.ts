'use client';
import { useState } from 'react';
import { nestApi } from '@/config/api.config';
import usePlanStore, { GooglePlace } from '@/store/usePlanStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { insertTransitStops } from '@/utils/transitStops';
import { sortDayPlaces } from '@/utils/aiSort';
import { arrangeWithSlots } from '@/utils/slotLayout';

// AI로 채우기 — 동시에 처리할 날짜 수
const DAY_CONCURRENCY = 3;
// 예산 스낵바 표시 단위 — 원 → 만원
const MAN_WON = 10_000;

// 일정 탭 'AI로 채우기' — /ai/generate로 날짜별 장소를 받아 resolve → 정렬 → 하차역 삽입까지.
// PlanContainer(화면)에서 분리한 동작 전용 훅
export function useAutoFill() {
  const dayPlans          = usePlanStore((s) => s.dayPlans);
  const dayCities         = usePlanStore((s) => s.dayCities);
  const tripConfig        = usePlanStore((s) => s.tripConfig);
  const searchParams      = usePlanStore((s) => s.searchParams);
  const addPlaceToDayPlan = usePlanStore((s) => s.addPlaceToDayPlan);
  const reorderDayPlan    = usePlanStore((s) => s.reorderDayPlan);
  const setAiBusy         = usePlanStore((s) => s.setAiBusy);
  const { show } = useSnackbar();
  const [isGenerating, setIsGenerating] = useState(false);
  // "일정 채우는 중... (1 / 3일)" 형태로 오버레이에 표시
  const [generateProgress, setGenerateProgress] = useState<string | null>(null);

  // AI 일정 자동생성 — Gemini로 장소 목록 생성 후 resolve + 정렬까지 한 번에
  const handleGenerate = async () => {
    if (dayPlans.length === 0 || isGenerating) return;
    const cityName = searchParams || '여행지';

    setIsGenerating(true);
    setAiBusy(true);
    setGenerateProgress('일정 계획 중...');
    try {
      const dates = dayPlans.map((d) => d.date);
      const res = await nestApi.post<{
        city: string;
        day_plans: { date: string; city?: string; places: { name: string; category: string; reason: string }[] }[];
        budget_estimate?: { estimated_total_krw: number; over_budget: boolean; note: string } | null;
      }>('/ai/generate', {
        city: cityName,
        dates,
        day_cities: dayCities,
        // 예산이 설정돼 있으면 그 안에 맞춰 생성 — 미설정이면 필드 자체를 보내지 않음
        ...(tripConfig.budget ? { budget_krw: tripConfig.budget } : {}),
      });

      const total = res.data.day_plans.length;
      const usedIds = new Set(dayPlans.flatMap((d) => d.places.filter((p) => !p.slotType).map((p) => p.place_id)));
      let doneDays = 0;
      setGenerateProgress(`장소 찾는 중... (0 / ${total}일)`);

      // 하루치 처리 — 장소 찾기(resolve)는 동시에, 일정에는 AI가 준 순서대로 넣는다.
      // 예전엔 장소 하나·날짜 하루씩 차례로 기다려 4일×5곳이면 resolve 20번 + 정렬 4번이 줄지어 돌았다
      const processDay = async (dp: (typeof res.data.day_plans)[number]): Promise<{ added: number; failed: number }> => {
        const existing = dayPlans.find((d) => d.date === dp.date);
        const hasNormal = existing?.places.some((p) => !p.slotType) ?? false;
        // 이미 일반 장소가 있는 날은 건너뜀 — 사용자가 직접 추가한 장소 보호
        if (hasNormal) return { added: 0, failed: 0 };

        // 사용자 입력 도시 → Gemini 반환 도시 → 대표 도시 순으로 폴백
        const resolveCity = dayCities[dp.date] || dp.city || cityName;
        const resolvedOrNull = await Promise.all(
          dp.places.map((place) =>
            nestApi
              .post<GooglePlace | null>('/place-search/resolve', { name: place.name, city: resolveCity, category: place.category })
              .then((r): GooglePlace | null => (r.data ? { ...r.data, rating: null, category: place.category } : null))
              .catch(() => null),
          ),
        );
        // 같은 장소(place_id)는 일정 전체에서 한 번만 — AI가 다른 이름으로 같은 곳을 내면 연속 중복이 됐다.
        // 날짜를 동시에 처리해도 이 거르기는 await 없이 한 번에 돌아 순서대로 자리를 차지한다
        const resolvedPlaces = resolvedOrNull.filter((p): p is GooglePlace => {
          if (!p || usedIds.has(p.place_id)) return false;
          usedIds.add(p.place_id);
          return true;
        });
        resolvedPlaces.forEach((gp) => addPlaceToDayPlan(dp.date, gp));

        // 날짜별 장소 삽입 후 /ai/sort 호출 — timeSlot 부여·동선 정렬·이동수단, 이어서 하차역 삽입(챗봇 생성과 동일)
        if (resolvedPlaces.length >= 2) {
          try {
            const sortedPlaces = await sortDayPlaces(resolvedPlaces, dp.date);
            const existingPlaces = existing?.places ?? [];
            const dayIndex = dayPlans.findIndex((d) => d.date === dp.date);
            const isFirst = dayIndex === 0;

            // 첫날만 도착 공항을 기준점으로 앞에 붙여 공항→첫 관광지 구간에도 하차역을 넣는다 (챗봇 생성과 동일)
            const airportArrive = existingPlaces.find((p) => p.slotType === 'airport_arrive');
            const anchorBefore = isFirst && airportArrive ? airportArrive : null;
            const withStops = await insertTransitStops([...(anchorBefore ? [anchorBefore] : []), ...sortedPlaces]);
            const slotPlaces = anchorBefore ? withStops.filter((p) => p.place_id !== anchorBefore.place_id) : withStops;

            // 슬롯(호텔·공항)은 제자리 유지 — 위치 규칙은 utils/slotLayout 한 곳에서 관리
            reorderDayPlan(dp.date, arrangeWithSlots(existingPlaces, slotPlaces, dayIndex, dayPlans.length));
          } catch {
            // 정렬 실패는 이미 추가된 장소 유지
          }
        }

        doneDays += 1;
        setGenerateProgress(`일정 채우는 중... (${doneDays} / ${total}일)`);
        // 중복으로 거른 장소는 못 찾은 것이 아니라 실패에 넣지 않는다
        return { added: resolvedPlaces.length, failed: resolvedOrNull.filter((p) => p === null).length };
      };

      // 날짜는 최대 DAY_CONCURRENCY개씩 동시에 — 한꺼번에 다 보내면 하차역 선택(분당 30회 제한)에 걸릴 수 있다
      const dayResults: { added: number; failed: number }[] = [];
      for (let i = 0; i < res.data.day_plans.length; i += DAY_CONCURRENCY) {
        dayResults.push(...(await Promise.all(res.data.day_plans.slice(i, i + DAY_CONCURRENCY).map(processDay))));
      }
      const totalAdded = dayResults.reduce((n, r) => n + r.added, 0);
      const totalFailed = dayResults.reduce((n, r) => n + r.failed, 0);

      // 결과 피드백
      if (totalAdded === 0) {
        show('장소 정보를 가져오지 못했어요. 다시 시도해 주세요.', 'error');
      } else if (totalFailed > 0) {
        show(`${totalAdded}개 추가 완료, ${totalFailed}개는 찾을 수 없어 건너뛰었어요.`, 'warning');
      } else {
        show(`${totalAdded}개 장소를 일정에 추가하고 정렬했어요.`, 'success');
      }

      // 예산 안내 — 예산을 설정한 경우에만 예상 경비와 초과 여부를 별도로 알린다
      const est = res.data.budget_estimate;
      if (totalAdded > 0 && est && tripConfig.budget) {
        const estimateMan = Math.round(est.estimated_total_krw / MAN_WON);
        const budgetMan = Math.round(tripConfig.budget / MAN_WON);
        if (est.over_budget) {
          const overMan = estimateMan - budgetMan;
          show(`예상 경비 약 ${estimateMan}만원 — 예산보다 ${overMan}만원 초과해요. 일부 장소를 조정해 보세요.`, 'warning');
        } else {
          show(`예상 경비 약 ${estimateMan}만원으로 예산(${budgetMan}만원) 안에 맞췄어요.`, 'info');
        }
      }
    } catch {
      show('일정 자동생성에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setIsGenerating(false);
      setAiBusy(false);
      setGenerateProgress(null);
    }
  };

  return { isGenerating, generateProgress, handleGenerate };
}
