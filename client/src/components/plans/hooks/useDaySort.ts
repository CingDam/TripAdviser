'use client';
import { useState } from 'react';
import usePlanStore, { GooglePlace } from '@/store/usePlanStore';
import { sortDayPlaces } from '@/utils/aiSort';
import { arrangeWithSlots } from '@/utils/slotLayout';

// 선택한 날의 일반 장소 AI 정렬 — 슬롯(호텔·공항)은 정렬 대상이 아니고 제자리에 다시 붙인다
export function useDaySort(selectedDate: string, dayPlaces: GooglePlace[]) {
  const dayPlans       = usePlanStore((s) => s.dayPlans);
  const reorderDayPlan = usePlanStore((s) => s.reorderDayPlan);
  const setAiBusy      = usePlanStore((s) => s.setAiBusy);
  const [isSorting, setIsSorting] = useState(false);

  const handleSort = async () => {
    const normals = dayPlaces.filter((p) => !p.slotType);
    if (!selectedDate || selectedDate === 'all' || normals.length < 2 || isSorting) return;
    setIsSorting(true);
    setAiBusy(true);
    try {
      const sorted = await sortDayPlaces(normals, selectedDate);
      const dayIndex = dayPlans.findIndex((d) => d.date === selectedDate);
      reorderDayPlan(selectedDate, arrangeWithSlots(dayPlaces, sorted, dayIndex, dayPlans.length));
    } catch (err) {
      console.error('정렬 실패', err);
    } finally {
      setIsSorting(false);
      setAiBusy(false);
    }
  };

  return { isSorting, handleSort };
}
