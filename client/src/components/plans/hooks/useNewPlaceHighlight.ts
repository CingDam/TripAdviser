'use client';
import { useState, useEffect, useRef } from 'react';
import { GooglePlace } from '@/store/usePlanStore';
import { placeKey } from '@/utils/placeKey';

// 추가 애니메이션 표시 시간 — 끝나면 강조를 지운다
const NEW_PLACE_HIGHLIGHT_MS = 300;

// 새로 추가된 장소의 placeKey — 추가 애니메이션 대상
export function useNewPlaceHighlight(currentPlaces: GooglePlace[], isAllView: boolean): string | null {
  const [newPlaceId, setNewPlaceId] = useState<string | null>(null);
  // 이전 places 길이를 기억해 새로 추가된 항목만 애니메이션 트리거
  const prevPlacesLengthRef = useRef<number>(0);

  // 새 장소가 추가됐을 때 마지막 항목에 애니메이션 트리거 — 300ms 후 초기화
  useEffect(() => {
    const prev = prevPlacesLengthRef.current;
    if (!isAllView && currentPlaces.length > prev) {
      const added = currentPlaces[currentPlaces.length - 1];
      setNewPlaceId(placeKey(added));
      const timer = setTimeout(() => setNewPlaceId(null), NEW_PLACE_HIGHLIGHT_MS);
      prevPlacesLengthRef.current = currentPlaces.length;
      return () => clearTimeout(timer);
    }
    prevPlacesLengthRef.current = currentPlaces.length;
  }, [currentPlaces, isAllView]);

  return newPlaceId;
}
