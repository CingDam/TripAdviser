'use client';
import { useState } from 'react';
import usePlanStore, { GooglePlace } from '@/store/usePlanStore';
import { sortDayPlaces } from '@/utils/aiSort';
import { arrangeWithSlots } from '@/utils/slotLayout';
import { insertTransitStops } from '@/utils/transitStops';

// 선택한 날의 일반 장소 AI 정렬 + 하차역 넣기 — 챗봇 생성·'AI로 채우기'와 같은 순서(정렬 → 역)를 쓴다.
// 슬롯(호텔·공항)은 정렬 대상이 아니고 제자리에 다시 붙인다
export function useDaySort(selectedDate: string, dayPlaces: GooglePlace[]) {
  const dayPlans       = usePlanStore((s) => s.dayPlans);
  const reorderDayPlan = usePlanStore((s) => s.reorderDayPlan);
  const setAiBusy      = usePlanStore((s) => s.setAiBusy);
  const [isSorting, setIsSorting] = useState(false);

  const handleSort = async () => {
    // 전에 자동으로 넣은 하차역은 빼고 정렬한다 — 새 순서에 맞는 역을 다시 넣으므로, 남겨 두면 역이 쌓인다
    const normals = dayPlaces.filter((p) => !p.slotType && !p.autoTransit);
    if (!selectedDate || selectedDate === 'all' || normals.length < 2 || isSorting) return;
    setIsSorting(true);
    setAiBusy(true);
    try {
      const sorted = await sortDayPlaces(normals, selectedDate);
      const dayIndex = dayPlans.findIndex((d) => d.date === selectedDate);

      // 첫날만 도착 공항을 기준점으로 앞에 붙여 공항→첫 관광지 구간에도 하차역을 넣는다 (챗봇 생성과 동일).
      // 기준점은 판단에만 쓰고 결과에서 뺀다 — 공항은 슬롯으로 제자리에 다시 붙는다
      const airportArrive = dayPlaces.find((p) => p.slotType === 'airport_arrive');
      const anchor = dayIndex === 0 && airportArrive ? airportArrive : null;
      const withStops = await insertTransitStops(anchor ? [anchor, ...sorted] : sorted);
      const normalsWithStops = anchor ? withStops.filter((p) => p.place_id !== anchor.place_id) : withStops;

      reorderDayPlan(selectedDate, arrangeWithSlots(dayPlaces, normalsWithStops, dayIndex, dayPlans.length));
    } catch (err) {
      console.error('정렬 실패', err);
    } finally {
      setIsSorting(false);
      setAiBusy(false);
    }
  };

  return { isSorting, handleSort };
}
