'use client';
import { useMemo } from 'react';
import usePlanStore, { DayPlan } from '@/store/usePlanStore';
import { useOpeningHours } from './useOpeningHours';
import { hoursConflict } from '@/utils/openingHours';
import { dayLoad } from '@/utils/dayLoad';
import { placeKey } from '@/utils/placeKey';

// 화면에 보이는 날의 경고 — 영업시간 충돌(항목별)과 하루 과밀(날짜별)
export function usePlanWarnings(isAllView: boolean, dayPlans: DayPlan[], selectedDate: string) {
  // 영업시간 충돌 — 시간대(AI 정렬 결과)가 붙은 장소만 영업시간을 조회해 그 시간대에 문을 여는지 본다
  const visibleDays = useMemo(
    () => (isAllView ? dayPlans : dayPlans.filter((d) => d.date === selectedDate)),
    [isAllView, dayPlans, selectedDate],
  );
  const hoursIds = useMemo(
    () => [...new Set(visibleDays.flatMap((d) => d.places.filter((p) => p.timeSlot && !p.slotType).map((p) => p.place_id)))],
    [visibleDays],
  );
  const hoursById = useOpeningHours(hoursIds);
  const hoursWarnings = useMemo(() => {
    const out: Record<string, string> = {};
    for (const d of visibleDays)
      for (const p of d.places) {
        const msg = hoursConflict(hoursById[p.place_id], d.date, p.timeSlot);
        // 같은 장소가 두 번 있어도 시간대가 다를 수 있어 항목별로 둔다
        if (msg) out[placeKey(p)] = msg;
      }
    return out;
  }, [visibleDays, hoursById]);

  // 하루 과밀 경고 — 이동시간(직선거리 추정) 합과 장소 수
  const useCar = usePlanStore((s) => s.tripConfig.useCar);
  const loadByDate = useMemo(
    () => Object.fromEntries(visibleDays.map((d) => [d.date, dayLoad(d.places, useCar)])),
    [visibleDays, useCar],
  );

  return { hoursWarnings, loadByDate };
}
