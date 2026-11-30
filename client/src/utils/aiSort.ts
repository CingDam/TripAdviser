import { nestApi } from '@/config/api.config';
import usePlanStore, { GooglePlace, TransitMode } from '@/store/usePlanStore';

type SortResponse = { places: { place: GooglePlace; time_slot: string; transit_mode?: TransitMode | null }[] };

// 하루치 일반 장소를 AI 정렬(/ai/sort) — 시간대·순서·이동수단이 붙은 목록을 돌려준다.
// 슬롯(호텔·공항)은 넘기지 않는다 — 위치가 고정이라 정렬 후 arrangeWithSlots로 다시 붙인다
export async function sortDayPlaces(places: GooglePlace[], date: string, signal?: AbortSignal): Promise<GooglePlace[]> {
  const res = await nestApi.post<SortResponse>(
    '/ai/sort',
    // use_car — 끄면 이동수단 판단에서 '차량'을 제외 (호출 시점 최신값을 getState로 조회)
    { places, date, use_car: usePlanStore.getState().tripConfig.useCar },
    signal ? { signal } : undefined,
  );
  return res.data.places.map((item) => ({ ...item.place, timeSlot: item.time_slot, transitMode: item.transit_mode }));
}
