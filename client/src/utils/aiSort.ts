import { nestApi } from '@/config/api.config';
import usePlanStore, { GooglePlace, TransitMode } from '@/store/usePlanStore';

type SortResponse = { places: { place: GooglePlace; time_slot: string; transit_mode?: TransitMode | null }[] };

// 같은 장소를 두 번 넣은 날도 정렬되게 — ai-server는 place_id 중복을 환각으로 보고 거부하므로(502),
// 두 번째부터 접미사를 붙여 보내고 응답에서 원래 항목으로 되돌린다. 접미사는 ai-server place_id 형식([A-Za-z0-9_-])을 지킨다
const DUP_SUFFIX = '__dup';

// 하루치 일반 장소를 AI 정렬(/ai/sort) — 시간대·순서·이동수단이 붙은 목록을 돌려준다.
// 슬롯(호텔·공항)은 넘기지 않는다 — 위치가 고정이라 정렬 후 arrangeWithSlots로 다시 붙인다
export async function sortDayPlaces(places: GooglePlace[], date: string, signal?: AbortSignal): Promise<GooglePlace[]> {
  const seen = new Map<string, number>();
  const byKey = new Map<string, GooglePlace>();
  const sent = places.map((p) => {
    const n = seen.get(p.place_id) ?? 0;
    seen.set(p.place_id, n + 1);
    const key = n === 0 ? p.place_id : `${p.place_id}${DUP_SUFFIX}${n}`;
    byKey.set(key, p);
    return { ...p, place_id: key };
  });

  const res = await nestApi.post<SortResponse>(
    '/ai/sort',
    // use_car — 끄면 이동수단 판단에서 '차량'을 제외 (호출 시점 최신값을 getState로 조회)
    { places: sent, date, use_car: usePlanStore.getState().tripConfig.useCar },
    signal ? { signal } : undefined,
  );
  // 응답의 place 대신 보낸 원본을 쓴다 — 서버를 거치며 빠지는 uid·메모·사진을 지키고 place_id 접미사를 되돌린다
  return res.data.places.map((item) => ({
    ...(byKey.get(item.place.place_id) ?? item.place),
    timeSlot: item.time_slot,
    transitMode: item.transit_mode,
  }));
}
