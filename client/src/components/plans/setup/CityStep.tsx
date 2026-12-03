'use client';
import { useEffect, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { nestApi } from '@/config/api.config';
import type { CityDto } from '@/constants/cities';
import { useCityAutocomplete, type CitySuggestion, type PickedCity } from '@/hook/useCityAutocomplete';

// 인기 도시 칩 개수 — 한두 줄에 들어가는 정도. 나머지는 검색으로 찾는다
const POPULAR_LIMIT = 8;

interface Props {
  city: PickedCity | null;
  onChange: (city: PickedCity | null) => void;
}

// 마법사 1단계 — 도시 검색(자동완성) 또는 인기 도시 칩으로 고른다
export default function CityStep({ city, onChange }: Props) {
  const { input, handleInput, suggestions, isLoading, clear, resolve } = useCityAutocomplete();
  const [popular, setPopular] = useState<CityDto[]>([]);
  const [resolving, setResolving] = useState(false);

  // 인기 도시 — 일정이 많은 순. 실패하면 칩 없이 검색만 보인다
  useEffect(() => {
    let alive = true;
    nestApi
      .get<CityDto[]>('/city')
      .then(({ data }) => {
        if (alive) setPopular([...data].sort((a, b) => b.planCount - a.planCount).slice(0, POPULAR_LIMIT));
      })
      .catch(() => { /* 칩 없이 진행 */ });
    return () => { alive = false; };
  }, []);

  const pickSuggestion = async (s: CitySuggestion) => {
    setResolving(true);
    const picked = await resolve(s);
    setResolving(false);
    clear();
    onChange(picked);
  };

  return (
    <div className="flex flex-col gap-6">
      {city && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-white dark:bg-[#2c2c2e] border border-[#2563EB] dark:border-[#60A5FA]/60">
          <MapPin size={18} className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0" />
          <span className="flex-1 min-w-0 text-base font-bold text-gray-900 dark:text-white/90 truncate">{city.name}</span>
          <button
            onClick={() => onChange(null)}
            aria-label={`${city.name} 선택 취소`}
            className="w-11 h-11 -mr-2 flex items-center justify-center rounded-xl text-gray-500 dark:text-white/55 hover:text-gray-900 dark:hover:text-white/90 hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="setup-city" className="text-sm font-semibold text-gray-700 dark:text-white/75">
          {city ? '다른 도시로 바꾸기' : '도시 검색'}
        </label>
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-white/5 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/20 dark:focus-within:ring-[#60A5FA]/20 transition-surface">
          <Search size={16} className="text-gray-500 dark:text-white/55 flex-shrink-0" />
          <input
            id="setup-city"
            autoFocus={!city}
            value={input}
            onChange={(e) => handleInput(e.target.value)}
            placeholder="예: 도쿄, 파리, 시즈오카"
            autoComplete="off"
            className="flex-1 min-w-0 bg-transparent text-sm text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none"
          />
          {(isLoading || resolving) && <Loader2 size={14} className="animate-spin text-gray-500 dark:text-white/55 flex-shrink-0" />}
        </div>

        {suggestions.length > 0 && (
          <ul className="rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-[#2c2c2e] overflow-hidden max-h-64 overflow-y-auto">
            {suggestions.map((s) => (
              <li key={s.placePrediction.placeId}>
                <button
                  onClick={() => void pickSuggestion(s)}
                  disabled={resolving}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[#EFF6FF] dark:hover:bg-white/5 transition-colors text-left cursor-pointer disabled:opacity-50"
                >
                  <MapPin size={14} className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-900 dark:text-white/90">
                      {s.placePrediction.structuredFormat.mainText.text}
                    </span>
                    {s.placePrediction.structuredFormat.secondaryText && (
                      <span className="block text-xs text-gray-500 dark:text-white/55 truncate">
                        {s.placePrediction.structuredFormat.secondaryText.text}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {input.trim() && !isLoading && suggestions.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-white/55">검색 결과가 없어요</p>
        )}
      </div>

      {popular.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-gray-700 dark:text-white/75">많이 가는 도시</p>
          <div className="flex flex-wrap gap-2">
            {popular.map((c) => {
              const active = city?.name === c.cityName;
              return (
                <button
                  key={c.cityNum}
                  aria-pressed={active}
                  onClick={() => onChange({ name: c.cityName, lat: c.lat, lng: c.lng })}
                  className={`min-h-11 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer
                    ${active
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-white dark:bg-white/5 border-[#DBEAFE] dark:border-white/10 text-gray-800 dark:text-white/80 hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:text-[#60A5FA]'
                    }`}
                >
                  {c.cityName}
                  <span className={`ml-1.5 text-xs font-medium ${active ? 'text-white/85' : 'text-gray-500 dark:text-white/55'}`}>{c.country}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
