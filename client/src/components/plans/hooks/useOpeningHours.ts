'use client';

import { useEffect, useState } from 'react';
import type { OpeningPeriod } from '@/utils/openingHours';

// 장소별 영업시간(periods) 조회 — 영업시간 충돌 경고용.
// regularOpeningHours는 Places 상세의 상위 요금 필드라, 시간대가 붙은 장소(AI 정렬 후)만, 장소당 세션에 한 번만 부른다.
// 지도 스크립트는 MapContainer의 APIProvider가 올리므로 google 전역이 생길 때까지 기다린다
const cache = new Map<string, OpeningPeriod[] | null>();
const inflight = new Map<string, Promise<OpeningPeriod[] | null>>();
// 지도 스크립트가 늦게 뜨는 모바일(지도 탭을 안 연 경우)도 있어 넉넉히 기다리되 무한정은 아니게
const WAIT_STEP_MS = 500;
const WAIT_MAX_MS = 20_000;
const SESSION_KEY = 'planit:opening-hours';

function loadSessionCache() {
  if (cache.size > 0 || typeof window === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, OpeningPeriod[] | null>)) cache.set(k, v);
  } catch {
    /* 저장소를 못 쓰면 메모리 캐시만 */
  }
}
function saveSessionCache() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(Object.fromEntries(cache)));
  } catch {
    /* 무시 */
  }
}

async function placesLib(): Promise<google.maps.PlacesLibrary | null> {
  for (let waited = 0; waited <= WAIT_MAX_MS; waited += WAIT_STEP_MS) {
    if (typeof google !== 'undefined' && google.maps?.importLibrary) {
      return (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary;
    }
    // 외부 스크립트가 로드 완료 이벤트를 주지 않아 짧게 기다렸다 다시 확인한다
    await new Promise((r) => setTimeout(r, WAIT_STEP_MS));
  }
  return null;
}

async function fetchPeriods(placeId: string): Promise<OpeningPeriod[] | null> {
  if (cache.has(placeId)) return cache.get(placeId)!;
  const pending = inflight.get(placeId);
  if (pending) return pending;

  const job = (async () => {
    try {
      const lib = await placesLib();
      if (!lib) return null;
      const place = new lib.Place({ id: placeId });
      await place.fetchFields({ fields: ['regularOpeningHours'] });
      const periods = (place.regularOpeningHours?.periods ?? []).map((p) => ({
        open: { day: p.open.day, hour: p.open.hour, minute: p.open.minute },
        close: p.close ? { day: p.close.day, hour: p.close.hour, minute: p.close.minute } : null,
      }));
      cache.set(placeId, periods);
      saveSessionCache();
      return periods;
    } catch {
      // 직접 입력한 장소·삭제된 장소 등 — 다시 부르지 않게 '모름'으로 기억한다
      cache.set(placeId, null);
      return null;
    } finally {
      inflight.delete(placeId);
    }
  })();
  inflight.set(placeId, job);
  return job;
}

export function useOpeningHours(placeIds: string[]): Record<string, OpeningPeriod[] | null> {
  const [hours, setHours] = useState<Record<string, OpeningPeriod[] | null>>({});
  const key = placeIds.join(',');

  useEffect(() => {
    loadSessionCache();
    let alive = true;
    void Promise.all(placeIds.map(async (id) => [id, await fetchPeriods(id)] as const)).then((entries) => {
      if (alive) setHours(Object.fromEntries(entries));
    });
    return () => {
      alive = false;
    };
    // key가 placeIds 내용을 대표한다 — 배열 자체는 렌더마다 새로 만들어진다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return hours;
}
