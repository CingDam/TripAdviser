import { nestApi } from '@/config/api.config';
import { GooglePlace } from '@/store/usePlanStore';

// 일정 구간마다 하차역을 넣는 공용 로직 — 챗봇 일정 생성(일정 탭 'AI로 채우기'도 챗봇이 맡는다)과 정렬 버튼이 같은 기준을 쓴다.
// ai-server의 이동수단 판단(transit_service.infer_transit_modes)도 같은 거리·도보시간 기준이다.

// 직선거리는 강·산 우회를 반영하지 못해 역 삽입 판단이 부정확하다 — 이중 임계값으로 구간을 나눈다
const WALK_CONFIRM_KM = 0.8; // 이 이하는 직선이 우회를 감안해도 도보권 → 역 불필요 (경로 조회 생략)
const TRANSIT_CONFIRM_KM = 2.5; // 이 이상은 직선이어도 사실상 탑승 구간 → 역 삽입 (경로 조회 생략)
const WALK_LIMIT_MIN = 15; // 회색지대(0.8~2.5km) 실제 도보시간이 이 값 초과면 역 삽입
const NEARBY_TRANSIT_RADIUS_M = 1000; // 도착지 반경 — 하차역 후보 조회용

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(h));
}

// nearby-transit 후보 — searchNearbyTransit가 반환하는 실제 장소(좌표·place_id 포함)
type TransitCandidate = {
  place_id: string;
  name: string;
  formatted_address: string;
  location: { lat: number; lng: number };
  types?: string[];
};

// 지정 좌표 반경에서 역 후보를 조회하고 LLM이 동선상 최적 역을 고른다.
// 후보 자체가 이미 nearby로 정확한 좌표·place_id를 가지므로 그 객체를 그대로 사용한다.
// (선택된 이름을 다시 resolve하면 textQuery가 타국 동명 역을 잡을 수 있어 — 예: '나라'→수원 — 오삽입)
// 실패하면 null — 호출부가 역 없이 진행
async function findTransitStop(
  coord: { lat: number; lng: number },
  radius: number,
  fromName: string,
  toName: string,
): Promise<GooglePlace | null> {
  try {
    const candidatesRes = await nestApi.post<TransitCandidate[]>(
      '/place-search/nearby-transit',
      { lat: coord.lat, lng: coord.lng, radius },
    );
    const candidates = candidatesRes.data;
    if (!candidates || candidates.length === 0) return null;

    // Gemini가 후보 중 동선상 최적 역 선택
    const selectRes = await nestApi.post<{ name: string }>('/ai/select-transit', {
      from_place: fromName,
      to_place: toName,
      candidates: candidates.map((c) => ({ name: c.name, formatted_address: c.formatted_address })),
    });
    const selectedName = selectRes.data?.name;
    if (!selectedName) return null;

    // 선택된 이름에 해당하는 후보를 그대로 사용 — 좌표·place_id 보존. 매칭 실패 시 첫 후보
    const chosen = candidates.find((c) => c.name === selectedName) ?? candidates[0];
    return {
      place_id: chosen.place_id,
      name: chosen.name,
      formatted_address: chosen.formatted_address,
      location: chosen.location,
      types: chosen.types ?? [],
      rating: null,
      category: '교통',
      autoTransit: true,
    };
  } catch {
    return null;
  }
}

// 회색지대(0.8~2.5km)에서 실제 도보시간으로 역 삽입 여부 판단.
// 직선거리는 강·산 우회를 못 잡으므로 이 구간만 Routes로 확인 — 조회 실패 시 직선거리 폴백(삽입)
async function shouldInsertByWalk(a: GooglePlace, b: GooglePlace): Promise<boolean> {
  try {
    const res = await nestApi.post<{ minutes: number | null }>('/place-search/walk-distance', {
      fromLat: a.location.lat,
      fromLng: a.location.lng,
      toLat: b.location.lat,
      toLng: b.location.lng,
    });
    const minutes = res.data?.minutes;
    if (minutes == null) return true; // 경로 조회 실패 → 보수적으로 삽입
    return minutes > WALK_LIMIT_MIN;
  } catch {
    return true; // 폴백 — 직선거리가 회색지대라는 건 이미 확인됨
  }
}

// resolvePlace 완료 후, 각 목적지로 이동하는 구간마다 그 목적지 근처 하차역을 목적지 바로 앞에 삽입한다.
// (공항→하카타역→텐진, 텐진→오호리공원역→오호리공원 처럼 "내려서 걷는" 역을 목적지 코앞에 둔다)
// - ~0.8km: 도보권 → 생략
// - 0.8~2.5km: 회색지대 → 실제 도보시간 조회 후 15분 초과 시 삽입
// - 2.5km+: 탑승 구간 → 항상 삽입
// 도착지(category='교통')가 이미 역인 구간만 건너뜀 — 출발지가 역이어도 하차역은 따로 필요하다.
// 역이 드문 도시(후보 0개)는 findTransitStop이 null을 반환해 자연히 생략 → 전 세계 대응
export async function insertTransitStops(places: GooglePlace[], signal?: AbortSignal): Promise<GooglePlace[]> {
  const result: GooglePlace[] = [];

  for (let i = 0; i < places.length; i++) {
    // 취소 — 남은 구간은 역 삽입 없이 원본 그대로 잇는다 (구간마다 외부 호출이 있어 빨리 끊어야 함)
    if (signal?.aborted) {
      result.push(...places.slice(i));
      break;
    }
    if (i === 0) {
      result.push(places[i]);
      continue;
    }

    const a = places[i - 1]; // 출발지
    const b = places[i]; // 도착지 — 하차역은 이쪽 근처

    // 도착지가 이미 역이면 그게 곧 하차점 → 별도 하차역 불필요.
    // 단, 출발지가 역이어도 건너뛰지 않는다 — 탑승역과 하차역은 다르므로
    // (교토역에서 타도 후시미이나리는 이나리역에서 내려 걸어야 함) 도착지 앞 하차역이 필요하다.
    if (b.category === '교통') {
      result.push(b);
      continue;
    }

    const dist = haversineKm(a.location, b.location);
    if (dist <= WALK_CONFIRM_KM) {
      result.push(b); // 도보 확정 — 역 불필요
      continue;
    }

    // 정렬(ai-server 이동수단 판단)이 이미 '도보'로 정한 회색지대 구간은 따르고 역을 넣지 않는다 —
    // 따로 다시 판단하면 걸어가는 두 구간 사이에 정류장이 끼던 불일치가 생겼다(쿠노잔→정류장→니혼다이라)
    if (dist <= TRANSIT_CONFIRM_KM && b.transitMode === '도보') {
      result.push(b);
      continue;
    }

    // 회색지대만 실제 도보시간 확인 — 그 외 구간은 거리로 바로 판단해 Routes 호출 절약
    if (dist <= TRANSIT_CONFIRM_KM && !(await shouldInsertByWalk(a, b))) {
      result.push(b);
      continue;
    }

    // 도착지 반경에서 하차역 1개 — 목적지 바로 앞에 삽입
    const stop = await findTransitStop(b.location, NEARBY_TRANSIT_RADIUS_M, a.name, b.name);
    // 고른 역이 바로 앞 장소와 같으면 넣지 않는다 — 저장했다 불러온 일정은 역 표시(category·autoTransit)가 없어
    // 이미 있는 역 뒤에 같은 역이 한 번 더 들어갈 수 있다
    if (stop && stop.place_id !== a.place_id) {
      // 이동수단 배지 — 정렬이 매긴 a→b 수단(탑승)은 이제 a→하차역 구간이고, 하차역→목적지는 걸어간다
      // 2.5km 넘게 '도보'라는 판단은 근처 역 정보가 없을 때의 AI 추정이다 — 탑승 구간이므로 수단을 비워 둔다
      const rideMode = b.transitMode === '도보' ? null : b.transitMode ?? null;
      result.push({ ...stop, transitMode: rideMode });
      result.push({ ...b, transitMode: '도보' });
    } else {
      result.push(b);
    }
  }

  return result;
}
