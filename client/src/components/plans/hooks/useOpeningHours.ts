'use client';

import { useEffect, useState } from 'react';
import { nestApi } from '@/config/api.config';
import type { OpeningPeriod } from '@/utils/openingHours';

// 장소별 영업시간(periods) 조회 — 영업시간 충돌 경고용.
// regularOpeningHours는 Places 상세의 상위 요금(Enterprise) 필드라 서버(Nest)가 7일 캐시해 사용자들이 나눠 쓴다.
// 예전처럼 브라우저가 Places SDK로 직접 부르면 같은 장소도 사용자마다·세션마다 다시 과금됐다.
// 여기 캐시는 같은 세션 안의 중복 요청만 막는다
const cache = new Map<string, OpeningPeriod[] | null>();
const inflight = new Map<string, Promise<void>>();
const SESSION_KEY = 'planit:opening-hours';
// 서버 DTO 상한과 같다 — 넘으면 나눠 보낸다
const MAX_PER_REQUEST = 30;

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

async function fetchChunk(placeIds: string[]): Promise<void> {
  try {
    const res = await nestApi.post<Record<string, OpeningPeriod[] | null>>('/place-search/opening-hours', { placeIds });
    for (const id of placeIds) cache.set(id, res.data[id] ?? null);
    saveSessionCache();
  } catch {
    // 서버·네트워크 오류(429 포함) — 경고를 못 띄울 뿐 일정 편집은 계속된다.
    // 캐시에 남기지 않아 다음에 화면이 다시 물을 때 재시도된다
  } finally {
    for (const id of placeIds) inflight.delete(id);
  }
}

// 캐시에 없고 진행 중도 아닌 id만 묶어서 묻는다 — 화면이 같은 장소를 여러 번 물어도 요청은 한 번
async function ensureLoaded(placeIds: string[]): Promise<void> {
  const missing = [...new Set(placeIds)].filter((id) => !cache.has(id) && !inflight.has(id));
  for (let i = 0; i < missing.length; i += MAX_PER_REQUEST) {
    const chunk = missing.slice(i, i + MAX_PER_REQUEST);
    const job = fetchChunk(chunk);
    for (const id of chunk) inflight.set(id, job);
  }
  await Promise.all(placeIds.map((id) => inflight.get(id)).filter((p): p is Promise<void> => !!p));
}

export function useOpeningHours(placeIds: string[]): Record<string, OpeningPeriod[] | null> {
  const [hours, setHours] = useState<Record<string, OpeningPeriod[] | null>>({});
  const key = placeIds.join(',');

  useEffect(() => {
    loadSessionCache();
    let alive = true;
    void ensureLoaded(placeIds).then(() => {
      if (alive) setHours(Object.fromEntries(placeIds.map((id) => [id, cache.get(id) ?? null])));
    });
    return () => {
      alive = false;
    };
    // key가 placeIds 내용을 대표한다 — 배열 자체는 렌더마다 새로 만들어진다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return hours;
}
