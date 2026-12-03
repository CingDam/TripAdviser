'use client';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { X, Plane, Hotel, Train, Wallet, ChevronLeft, ChevronRight } from 'lucide-react';
import type { GooglePlace, TripConfig } from '@/store/usePlanStore';
import PlaceSearch from './PlaceSearch';
import TimeField from './TimeField';
import { PlaceSearchResult, TRANSIT_TYPES } from '@/types/place';

type Tab = 'transport' | 'hotel' | 'budget';
// 출발지(집 공항)·도착지(현지 공항)를 각각 지정 — 시스템이 가는편·오는편을 자동 배치
type AirportField = 'airportDepart' | 'airportArrive';

// 예산은 사용자가 '만원' 단위로 입력하고 내부적으로 '원'으로 저장 — 입력 UX와 API 단위 분리
const MAN_WON = 10_000;
// 가성비 코스 입력 가이드용 프리셋(만원) — 자주 쓰는 1인 현지 예산 구간
const BUDGET_PRESETS_MAN = [30, 50, 80, 120];

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'transport', label: '교통편', icon: <Plane size={13} /> },
  { id: 'hotel', label: '숙소', icon: <Hotel size={13} /> },
  { id: 'budget', label: '예산·이동', icon: <Wallet size={13} /> },
];

const toggleClass = (active: boolean) =>
  `flex-1 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
    active
      ? 'bg-[#EFF6FF] dark:bg-[#2563EB]/20 border-[#2563EB] dark:border-[#3B82F6] text-[#2563EB] dark:text-[#60A5FA]'
      : 'border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/55 hover:border-gray-400'
  }`;

interface Props {
  draft: TripConfig;
  setDraft: Dispatch<SetStateAction<TripConfig>>;
  isDayTrip: boolean;
}

const toGooglePlace = (p: PlaceSearchResult, slotType: GooglePlace['slotType']): GooglePlace => ({
  place_id: p.place_id,
  name: p.name,
  formatted_address: p.formatted_address,
  location: p.location,
  types: p.types,
  slotType,
});

// 요약 목록의 한 줄 — 지금 고른 값. 아무것도 없으면 '정하지 않음'
function summarize(tab: Tab, d: TripConfig, isDayTrip: boolean): string {
  if (tab === 'transport') {
    const route = [d.airportDepart?.name, d.airportArrive?.name].filter(Boolean).join(' → ');
    const time = d.arrivalTime ? ` · ${d.arrivalTime} 도착` : '';
    return route ? route + time : '정하지 않음';
  }
  if (tab === 'hotel') return isDayTrip ? '당일치기는 필요 없어요' : d.hotel?.name ?? '정하지 않음';
  const budget = d.budget !== null ? `1인 ${d.budget / MAN_WON}만원` : '예산 없음';
  return `${budget} · ${d.useCar ? '차 이용' : '대중교통'}`;
}

const isTransit = (place: GooglePlace) => place.types?.some((t) => TRANSIT_TYPES.includes(t));

// 선택된 장소 칩 — 공항·역·호텔 공용
function PlaceChip({ place, label, icon, onRemove }: { place: GooglePlace; label?: string; icon: React.ReactNode; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#EFF6FF] dark:bg-[#2563EB]/10 border border-[#DBEAFE] dark:border-[#3B82F6]/30">
      <span className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        {label && <p className="text-[10px] text-[#2563EB] dark:text-[#60A5FA] font-semibold">{label}</p>}
        <p className="text-xs font-semibold text-gray-800 dark:text-white/80 truncate">{place.name}</p>
        <p className="text-[10px] text-gray-500 dark:text-white/55 truncate">{place.formatted_address}</p>
      </div>
      <button
        onClick={onRemove}
        aria-label={`${place.name} 빼기`}
        className="w-8 h-8 -mr-1 flex items-center justify-center rounded-lg text-gray-500 dark:text-white/55 hover:text-red-500 transition-colors cursor-pointer"
      >
        <X size={12} />
      </button>
    </div>
  );
}

// 교통편·숙소·예산 입력 — 마법사 4단계(새 일정 화면·일정 화면의 '여행 설정' 창)에서 쓴다.
// 값은 부모의 draft에만 쓰고, 일정에 반영(applyTripConfig)은 부모가 확정 버튼에서 한다
const TripSetupForm = ({ draft, setDraft, isDayTrip }: Props) => {
  // null — 세 항목 요약 목록. 처음부터 입력칸을 다 펼치지 않고, 고른 항목만 연다(4단계가 무겁다는 점검 결과)
  const [tab, setTab] = useState<Tab | null>(null);
  // 지금 검색 중인 끝점 — 출발지(집)와 도착지(현지)를 번갈아 선택
  const [activeField, setActiveField] = useState<AirportField>('airportDepart');

  const handleSelectAirport = (place: PlaceSearchResult) => {
    setDraft((prev) => ({
      ...prev,
      [activeField]: toGooglePlace(place, activeField === 'airportDepart' ? 'airport_depart' : 'airport_arrive'),
    }));
    // 출발지를 막 골랐으면 도착지 입력으로 넘겨 흐름을 매끄럽게
    if (activeField === 'airportDepart') setActiveField('airportArrive');
  };

  return (
    <div className="flex flex-col min-h-0 flex-1">
      {tab === null ? (
        // 요약 목록 — 항목마다 지금 값(없으면 '정하지 않음')을 보여 주고, 누르면 그 항목만 연다
        <ul className="py-2 flex flex-col divide-y divide-gray-100 dark:divide-white/8">
          {TABS.map(({ id, label, icon }) => (
            <li key={id}>
              <button
                onClick={() => setTab(id)}
                className="w-full min-h-14 flex items-center gap-3 py-2 text-left cursor-pointer group"
              >
                <span className="w-9 h-9 rounded-xl bg-[#EFF6FF] dark:bg-white/5 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center flex-shrink-0">
                  {icon}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-gray-900 dark:text-white/90">{label}</span>
                  <span className="block text-xs text-gray-500 dark:text-white/55 truncate">{summarize(id, draft, isDayTrip)}</span>
                </span>
                <ChevronRight size={16} className="text-gray-500 dark:text-white/55 group-hover:text-[#2563EB] flex-shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button
          onClick={() => setTab(null)}
          className="self-start -ml-2 mt-2 min-h-11 flex items-center gap-1 px-2 rounded-lg text-sm font-semibold text-gray-900 dark:text-white/90 hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
        >
          <ChevronLeft size={16} />
          {TABS.find((t) => t.id === tab)?.label}
        </button>
      )}

      {tab !== null && (
        <div className="pb-4 pt-1 flex flex-col gap-4 overflow-y-auto flex-1 min-h-0">
          {tab === 'transport' && (
            <>
              <p className="text-xs text-gray-500 dark:text-white/55 leading-relaxed">
                출발지(집)와 도착지(여행지)를 고르면 가는 편·오는 편에 자동으로 배치돼요. 공항·역·터미널 모두 가능합니다.
              </p>
              <div className="flex gap-2">
                {([['airportDepart', '출발지 (집)'], ['airportArrive', '도착지 (여행지)']] as const).map(([field, label]) => (
                  <button key={field} onClick={() => setActiveField(field)} aria-pressed={activeField === field} className={toggleClass(activeField === field)}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-1.5">
                {(['airportDepart', 'airportArrive'] as const).map((field) => {
                  const place = draft[field];
                  if (!place) return null;
                  return (
                    <PlaceChip
                      key={field}
                      place={place}
                      label={field === 'airportDepart' ? '출발지 (집)' : '도착지 (여행지)'}
                      icon={isTransit(place) ? <Train size={13} /> : <Plane size={13} />}
                      onRemove={() => setDraft((prev) => ({ ...prev, [field]: null }))}
                    />
                  );
                })}
              </div>
              {/* 검색 — activeField 전환 시 리마운트해 내부 검색어 초기화 */}
              <PlaceSearch key={activeField} mode="transit" onSelect={handleSelectAirport} resultMaxHeight="max-h-72" />

              {/* 항공편 시각 (선택) — 첫날·마지막날 가용시간 판단용. 자동생성 시 장소 수 차등에 사용 */}
              {!isDayTrip && (
                <div className="flex flex-col gap-2 pt-3 border-t border-gray-100 dark:border-white/8">
                  <p className="text-xs text-gray-500 dark:text-white/55 leading-relaxed">
                    항공편 시각을 넣으면 첫날·마지막날을 반나절로 알아서 채워요.
                  </p>
                  <div className="flex flex-col gap-2.5">
                    <TimeField
                      label="현지 도착 (첫날)"
                      value={draft.arrivalTime ?? null}
                      onChange={(v) => setDraft((prev) => ({ ...prev, arrivalTime: v }))}
                    />
                    <TimeField
                      label="출국 (마지막날)"
                      value={draft.departureTime ?? null}
                      onChange={(v) => setDraft((prev) => ({ ...prev, departureTime: v }))}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'hotel' && (
            <>
              <p className="text-xs text-gray-500 dark:text-white/55 leading-relaxed">
                {isDayTrip
                  ? '당일치기는 숙소를 정하지 않아도 돼요.'
                  : '숙소는 날마다 일정의 처음과 끝에 들어가요. 날짜별로 바꾸려면 일정 패널에서 숙소 칸을 누르세요.'}
              </p>
              {!isDayTrip && (
                <>
                  {draft.hotel && (
                    <PlaceChip
                      place={draft.hotel}
                      icon={<Hotel size={13} />}
                      onRemove={() => setDraft((prev) => ({ ...prev, hotel: null }))}
                    />
                  )}
                  <PlaceSearch
                    mode="hotel"
                    onSelect={(place) => setDraft((prev) => ({ ...prev, hotel: toGooglePlace(place, 'hotel') }))}
                    resultMaxHeight="max-h-72"
                  />
                </>
              )}
            </>
          )}

          {tab === 'budget' && (
            <>
              {/* 예산 — 자동생성 시 ai-server가 이 금액에 맞춰 장소 등급·수를 조절(가성비 코스) */}
              <div className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-gray-700 dark:text-white/75">1인 예산</p>
                <p className="text-xs text-gray-500 dark:text-white/55 leading-relaxed">
                  항공·숙박을 뺀 현지 경비예요. 넣으면 그 안에 맞춰 일정을 짜요.
                </p>
                <div className="flex gap-1.5">
                  {BUDGET_PRESETS_MAN.map((man) => {
                    const isActive = draft.budget === man * MAN_WON;
                    return (
                      <button
                        key={man}
                        aria-pressed={isActive}
                        onClick={() => setDraft((prev) => ({ ...prev, budget: isActive ? null : man * MAN_WON }))}
                        className={`${toggleClass(isActive)} tabular-nums`}
                      >
                        {man}만
                      </button>
                    );
                  })}
                </div>
                <div className="relative">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    aria-label="1인 예산 직접 입력(만원)"
                    value={draft.budget !== null ? draft.budget / MAN_WON : ''}
                    onChange={(e) => {
                      // 빈 값·0 이하는 '예산 미설정(null)'으로 — 0원 예산은 무의미하므로 리셋과 동일 취급
                      const man = Number(e.target.value);
                      setDraft((prev) => ({ ...prev, budget: e.target.value === '' || man <= 0 ? null : man * MAN_WON }));
                    }}
                    placeholder="직접 입력"
                    className="w-full px-3 py-2 pr-12 rounded-xl text-xs tabular-nums bg-white dark:bg-[#252527] border border-[#DBEAFE] dark:border-white/10 text-gray-800 dark:text-white/80 placeholder:text-gray-500 dark:placeholder:text-white/55 focus-visible:ring-2 focus-visible:ring-[#2563EB] focus:outline-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-500 dark:text-white/55 pointer-events-none">만원</span>
                </div>
              </div>

              {/* 차량 이용 여부 — off면 AI 이동수단 추정에서 '차량'을 빼고 대중교통으로만 안내 */}
              <div className="flex items-center gap-3 pt-3 border-t border-gray-100 dark:border-white/8">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-gray-700 dark:text-white/75">현지에서 차 이용</p>
                  <p className="text-xs text-gray-500 dark:text-white/55 leading-relaxed">
                    끄면 렌터카·자가용 없이 대중교통·도보 기준으로 이동을 안내해요.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.useCar}
                  aria-label="현지에서 차 이용"
                  onClick={() => setDraft((prev) => ({ ...prev, useCar: !prev.useCar }))}
                  className={`relative w-10 h-6 rounded-full flex-shrink-0 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[#2563EB]
                    ${draft.useCar ? 'bg-[#2563EB] dark:bg-[#2563EB]' : 'bg-gray-200 dark:bg-white/10'}`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none
                      ${draft.useCar ? 'translate-x-4' : ''}`}
                  />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default TripSetupForm;
