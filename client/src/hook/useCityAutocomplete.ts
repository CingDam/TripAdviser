'use client';
import { useEffect, useRef, useState } from 'react';

interface PlacePrediction {
  placeId: string;
  structuredFormat: {
    mainText: { text: string };
    secondaryText?: { text: string };
  };
}

export interface CitySuggestion {
  placePrediction: PlacePrediction;
}

// 고른 도시 — 좌표를 못 얻으면 null(일정 화면 검색이 도시 이름으로 위치를 보정한다)
export interface PickedCity {
  name: string;
  lat: number | null;
  lng: number | null;
}

const GOOGLE_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!;
// 입력마다 API 호출 시 Rate Limit 위험 — 마지막 입력만 처리
const DEBOUNCE_MS = 300;

// 도시 이름 자동완성(Places autocomplete, locality) — 메인의 도시 검색과 새 일정 마법사가 같이 쓴다
export function useCityAutocomplete() {
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState<CitySuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 요청 순번 — 늦게 도착한 이전 입력의 응답이 새 목록을 덮지 않게 한다
  const seqRef = useRef(0);

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  const fetchSuggestions = async (query: string) => {
    const seq = ++seqRef.current;
    if (!query.trim()) { setSuggestions([]); return; }
    setIsLoading(true);
    try {
      const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': GOOGLE_API_KEY,
        },
        body: JSON.stringify({
          input: query,
          includedPrimaryTypes: ['locality'],
          languageCode: 'ko',
        }),
      });
      const data = await res.json();
      if (seq === seqRef.current) setSuggestions(data.suggestions ?? []);
    } catch {
      if (seq === seqRef.current) setSuggestions([]);
    } finally {
      if (seq === seqRef.current) setIsLoading(false);
    }
  };

  const handleInput = (value: string) => {
    setInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => fetchSuggestions(value), DEBOUNCE_MS);
  };

  const clear = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    seqRef.current += 1;
    setIsLoading(false);
    setInput('');
    setSuggestions([]);
  };

  // 자동완성 항목의 좌표를 조회한다 — 실패하면 이름만 돌려준다
  const resolve = async (suggestion: CitySuggestion): Promise<PickedCity> => {
    const { placeId, structuredFormat } = suggestion.placePrediction;
    const name = structuredFormat.mainText.text;
    try {
      const res = await fetch(
        `https://places.googleapis.com/v1/places/${placeId}?fields=location`,
        { headers: { 'X-Goog-Api-Key': GOOGLE_API_KEY } },
      );
      const data = await res.json();
      return { name, lat: data.location.latitude, lng: data.location.longitude };
    } catch {
      return { name, lat: null, lng: null };
    }
  };

  return { input, handleInput, suggestions, isLoading, clear, resolve };
}

// 일정 화면 주소 — 좌표가 있으면 지도 중심·도시 검색 범위에 쓰인다
export function planHrefForCity(city: PickedCity): string {
  const q = `/plan?q=${encodeURIComponent(city.name)}`;
  return city.lat !== null && city.lng !== null ? `${q}&lat=${city.lat}&lng=${city.lng}` : q;
}
