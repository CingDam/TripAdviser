'use client';
import { useState } from 'react';
import usePlanStore, { GooglePlace } from '@/store/usePlanStore';
import { sortDayPlaces } from '@/utils/aiSort';
import { arrangeWithSlots } from '@/utils/slotLayout';
import { insertTransitStops } from '@/utils/transitStops';

// 정렬할 일반 장소가 이보다 적으면 순서를 바꿀 게 없다
const MIN_SORTABLE = 2;

// 전에 자동으로 넣은 하차역은 빼고 정렬한다 — 새 순서에 맞는 역을 다시 넣으므로, 남겨 두면 역이 쌓인다
const sortableOf = (places: GooglePlace[]) => places.filter((p) => !p.slotType && !p.autoTransit);

// 그 날짜에 정렬할 장소가 있는지 — 챗봇 [정렬] 버튼도 같은 기준을 쓴다
export function canSortDay(date: string): boolean {
  const day = usePlanStore.getState().dayPlans.find((d) => d.date === date);
  return !!day && sortableOf(day.places).length >= MIN_SORTABLE;
}

// 한 날짜의 일반 장소 AI 정렬 + 하차역 넣기 — 챗봇 생성과 같은 순서(정렬 → 역)를 쓴다.
// 슬롯(호텔·공항)은 정렬 대상이 아니고 제자리에 다시 붙인다. 일정 패널 버튼과 챗봇 [정렬] 버튼이 함께 쓴다
export async function sortDay(date: string): Promise<void> {
  const { dayPlans, reorderDayPlan } = usePlanStore.getState();
  const dayIndex = dayPlans.findIndex((d) => d.date === date);
  const dayPlaces = dayPlans[dayIndex]?.places ?? [];
  const normals = sortableOf(dayPlaces);
  if (normals.length < MIN_SORTABLE) return;

  const sorted = await sortDayPlaces(normals, date);
  // 첫날만 도착 공항을 기준점으로 앞에 붙여 공항→첫 관광지 구간에도 하차역을 넣는다 (챗봇 생성과 동일).
  // 기준점은 판단에만 쓰고 결과에서 뺀다 — 공항은 슬롯으로 제자리에 다시 붙는다
  const airportArrive = dayPlaces.find((p) => p.slotType === 'airport_arrive');
  const anchor = dayIndex === 0 && airportArrive ? airportArrive : null;
  const withStops = await insertTransitStops(anchor ? [anchor, ...sorted] : sorted);
  const normalsWithStops = anchor ? withStops.filter((p) => p.place_id !== anchor.place_id) : withStops;

  reorderDayPlan(date, arrangeWithSlots(dayPlaces, normalsWithStops, dayIndex, dayPlans.length));
}

// 일정 패널 정렬 버튼 — 선택한 날을 정렬하고 진행 상태를 보여준다
export function useDaySort(selectedDate: string, dayPlaces: GooglePlace[]) {
  const setAiBusy = usePlanStore((s) => s.setAiBusy);
  const [isSorting, setIsSorting] = useState(false);

  const handleSort = async () => {
    if (!selectedDate || selectedDate === 'all' || sortableOf(dayPlaces).length < MIN_SORTABLE || isSorting) return;
    setIsSorting(true);
    setAiBusy(true);
    try {
      await sortDay(selectedDate);
    } catch (err) {
      console.error('정렬 실패', err);
    } finally {
      setIsSorting(false);
      setAiBusy(false);
    }
  };

  return { isSorting, handleSort };
}
