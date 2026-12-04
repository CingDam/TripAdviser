'use client';
import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import usePlanStore, { type TripConfig } from '@/store/usePlanStore';
import Button from '@/components/common/Button';
import ModalOverlay from '@/components/common/ModalOverlay';
import type { PickedCity } from '@/hook/useCityAutocomplete';
import Calendar from '../Calender';
import CategoryIcon from '../CategoryIcon';
import TripSetupForm from '../TripSetupForm';
import { PACE_OPTIONS, STYLE_CHIPS, joinStyles, splitStyles } from '../ai-chat/types';
import CityStep from './CityStep';
import DayCityPicker from './DayCityPicker';
import { DAY_CITY_SKIP, bareCityName, resolveDayCities } from './dayCityAssign';

// 단계 순서가 곧 진행 순서다(도시 → 날짜 → 스타일 → 교통·숙소). 3·4단계는 건너뛸 수 있다
const STEPS = [
  { label: '어디로', title: '어디로 떠나세요?', hint: '여러 도시를 도는 여행이면 도시를 더 추가하세요. 날짜별 도시는 다음 단계에서 정해요.' },
  { label: '언제', title: '언제 가세요?', hint: '출발일과 돌아오는 날을 차례로 누르세요.' },
  { label: '어떤 여행', title: '어떤 여행을 좋아하세요?', hint: '하루 속도를 고르고, 좋아하는 종류를 골라요. 종류는 여러 개 골라도 되고 건너뛰어도 돼요.' },
  { label: '추가 설정', title: '교통편·숙소·예산', hint: '넣으면 일정 앞뒤와 하루 동선이 더 정확해져요. 비워 둬도 돼요.' },
] as const;

const LAST = STEPS.length - 1;

// 설정 창을 특정 단계로 열 때 쓰는 번호 — STEPS 순서와 같다
export const SETUP_STEP = { city: 0, dates: 1, style: 2, transport: 3 } as const;

// 교통·숙소 설정을 값으로 비교 — 입력 중 새 객체가 만들어져도 내용이 같으면 같은 설정이다
function sameTripConfig(a: TripConfig, b: TripConfig): boolean {
  return a.hotel?.place_id === b.hotel?.place_id
    && a.airportDepart?.place_id === b.airportDepart?.place_id
    && a.airportArrive?.place_id === b.airportArrive?.place_id
    && a.arrivalTime === b.arrivalTime
    && a.departureTime === b.departureTime
    && a.budget === b.budget
    && a.useCar === b.useCar;
}

export type SetupFinish = 'ai' | 'manual' | 'apply';

interface Props {
  // create — 새 일정 첫 화면(전체 화면, 순서대로). edit — 일정 화면의 '여행 설정' 창(단계를 자유롭게 오감)
  mode: 'create' | 'edit';
  initialCity: PickedCity | null;
  onCityChange: (city: PickedCity) => void;
  onFinish: (how: SetupFinish) => void;
  onClose?: () => void;
  // 설정 창을 특정 단계로 열 때(SETUP_STEP) — 날짜 줄·교통 아이콘이 바로 그 단계로 연다
  initialStep?: number;
}

export default function PlanSetupWizard({ mode, initialCity, onCityChange, onFinish, onClose, initialStep }: Props) {
  const isEdit = mode === 'edit';
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const dayCount = dayPlans.length;
  const storeStyle = usePlanStore((s) => s.travelStyle);
  const tripConfig = usePlanStore((s) => s.tripConfig);
  const setTravelStyle = usePlanStore((s) => s.setTravelStyle);
  const storePace = usePlanStore((s) => s.travelPace);
  const setTravelPace = usePlanStore((s) => s.setTravelPace);
  const setTripConfig = usePlanStore((s) => s.setTripConfig);
  const applyTripConfig = usePlanStore((s) => s.applyTripConfig);
  const setTripCities = usePlanStore((s) => s.setTripCities);
  const setDayCities = usePlanStore((s) => s.setDayCities);

  // 도시가 이미 정해져 들어왔으면(여행지 카드·메인 검색) 날짜부터 묻는다
  const [step, setStep] = useState(() => (isEdit ? initialStep ?? 0 : initialCity ? 1 : 0));
  // 고른 도시들(방문 순서). 설정 창은 지난 설정 + 챗봇이 정한 날짜별 도시까지 이어받는다(좌표 없는 도시는 lat null)
  const [cities, setCities] = useState<PickedCity[]>(() => {
    const { tripCities, dayCities } = usePlanStore.getState();
    const base = tripCities.length > 0 ? tripCities : initialCity ? [initialCity] : [];
    if (!isEdit) return base;
    const extra = [...new Set(Object.values(dayCities).map(bareCityName))]
      .filter((n) => n && n !== DAY_CITY_SKIP && !base.some((c) => c.name === n))
      .map((name): PickedCity => ({ name, lat: null, lng: null }));
    return [...base, ...extra];
  });
  const city = cities[0] ?? null;
  // 사용자가 직접 고른 날짜별 도시 — 고르지 않은 날은 순서대로 나눈 기본값(resolveDayCities)
  const [chosenDayCities, setChosenDayCities] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(usePlanStore.getState().dayCities).map(([d, v]) => [d, bareCityName(v)])),
  );
  const dates = useMemo(() => dayPlans.map((d) => d.date), [dayPlans]);
  const cityNames = useMemo(() => cities.map((c) => c.name), [cities]);
  const dayCityMap = useMemo(() => resolveDayCities(dates, cityNames, chosenDayCities), [dates, cityNames, chosenDayCities]);
  // 여러 개를 고를 수 있다 — 반영할 때 ', '로 이어 스토어에 넣는다
  const [styles, setStyles] = useState<string[]>(() => splitStyles(storeStyle));
  const [pace, setPace] = useState(storePace);
  // 교통·숙소는 확정할 때 한 번에 반영 — 반영(applyTripConfig)이 날짜별로 바꾼 숙소 칸까지 다시 깔기 때문
  const [tripDraft, setTripDraft] = useState<TripConfig>(tripConfig);

  // 날짜는 달력이 고르는 즉시 스토어에 들어간다(좌측 패널 달력과 같은 동작)
  const canNext = step === 0 ? city !== null : step === 1 ? dayCount > 0 : true;
  // 저장된 일정은 주소에 도시가 없을 수 있다 — 설정 창에선 도시 없이도 스타일·교통만 고칠 수 있게 한다
  const canFinish = (isEdit || city !== null) && dayCount > 0;

  // 여러 개 고를 수 있다 — 다시 누르면 뺀다. 칩에 없는 값(챗봇이 넣은 스타일)은 그대로 둔다
  const toggleStyle = (value: string) =>
    setStyles((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));

  const commit = (how: SetupFinish) => {
    if (!canFinish) return;
    if (city && city.name !== initialCity?.name) onCityChange(city);
    if (cities.length > 0) {
      setTripCities(cities);
      // 한 도시면 날짜별 도시를 비운다 — 생성은 대표 도시로 충분하고, 좌측 요약도 대표 도시만 보인다.
      // 챗봇이 넣은 다른 도시는 위에서 목록에 이어받았으므로, 도시가 하나라는 건 사용자가 그 도시들을 뺐다는 뜻이다
      setDayCities(cities.length > 1 ? dayCityMap : {});
    }
    setTravelStyle(joinStyles(styles));
    setTravelPace(pace);
    // 새 일정은 항상, 설정 창은 교통·숙소 값이 실제로 바뀌었을 때만 다시 깐다 — 반영하면 날짜별로 고친 슬롯이 초기화된다
    if (!isEdit || !sameTripConfig(tripDraft, tripConfig)) {
      setTripConfig(tripDraft);
      applyTripConfig();
    }
    onFinish(how);
  };

  const body = (
    <>
      {step === 0 && <CityStep cities={cities} onChange={setCities} />}

      {step === 1 && (
        <div className="flex flex-col gap-3">
          <div className="rounded-2xl bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE] dark:border-white/10 overflow-hidden [&>div]:border-b-0">
            <Calendar />
          </div>
          {isEdit && (
            <p className="text-xs text-gray-500 dark:text-white/55">날짜는 고르는 즉시 일정에 반영돼요. 범위 밖 날짜의 장소는 빠져요.</p>
          )}
          {cities.length > 1 && dayCount > 0 && (
            <DayCityPicker
              dates={dates}
              cityNames={cityNames}
              value={dayCityMap}
              onPick={(date, name) => setChosenDayCities((prev) => ({ ...prev, [date]: name }))}
            />
          )}
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-5">
          {/* 속도 — 하루에 몇 곳을 넣을지는 이 값과 장소 사이 거리로 AI 서버가 정한다 */}
          <div role="radiogroup" aria-label="하루 일정 속도" className="grid grid-cols-3 gap-2">
            {PACE_OPTIONS.map((opt) => {
              const active = pace === opt.value;
              return (
                <button
                  key={opt.value}
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPace(opt.value)}
                  className={`min-h-14 flex flex-col items-center justify-center gap-0.5 px-2 rounded-2xl border transition-colors cursor-pointer
                    ${active
                      ? 'bg-[#EFF6FF] dark:bg-[#2563EB]/20 border-[#2563EB] dark:border-[#60A5FA] text-[#2563EB] dark:text-[#60A5FA]'
                      : 'bg-white dark:bg-white/5 border-[#DBEAFE] dark:border-white/10 text-gray-800 dark:text-white/80 hover:border-[#2563EB]'
                    }`}
                >
                  <span className="text-sm font-semibold">{opt.label}</span>
                  <span className="text-xs tabular-nums text-gray-500 dark:text-white/55">{opt.hint}</span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {STYLE_CHIPS.map((chip) => {
              const active = styles.includes(chip.value);
              return (
                <button
                  key={chip.value}
                  aria-pressed={active}
                  onClick={() => toggleStyle(chip.value)}
                  className={`min-h-14 flex items-center gap-2.5 px-4 rounded-2xl border text-sm font-semibold text-left transition-colors cursor-pointer
                    ${active
                      ? 'bg-[#EFF6FF] dark:bg-[#2563EB]/20 border-[#2563EB] dark:border-[#60A5FA] text-[#2563EB] dark:text-[#60A5FA]'
                      : 'bg-white dark:bg-white/5 border-[#DBEAFE] dark:border-white/10 text-gray-800 dark:text-white/80 hover:border-[#2563EB]'
                    }`}
                >
                  <CategoryIcon category={chip.category} size={16} className="flex-shrink-0" />
                  <span className="flex-1 min-w-0">{chip.label}</span>
                  {active && <Check size={15} className="flex-shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="rounded-2xl bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE] dark:border-white/10 px-4 flex flex-col">
          <TripSetupForm draft={tripDraft} setDraft={setTripDraft} isDayTrip={dayCount === 1} />
        </div>
      )}
    </>
  );

  // 단계 표시 — 새 일정은 지나온 단계만, 설정 창은 모든 단계로 갈 수 있다
  const stepper = (
    <ol aria-label="일정 설정 단계" className="flex gap-1.5">
      {STEPS.map((s, i) => {
        const current = i === step;
        const reachable = isEdit || i < step;
        return (
          <li key={s.label} className="flex-1 min-w-0">
            <button
              onClick={() => reachable && setStep(i)}
              disabled={!reachable && !current}
              aria-current={current ? 'step' : undefined}
              className="w-full min-h-11 flex flex-col justify-center gap-1.5 text-left cursor-pointer disabled:cursor-default"
            >
              <span className={`h-1 rounded-full ${i <= step ? 'bg-[#2563EB] dark:bg-[#60A5FA]' : 'bg-[#DBEAFE] dark:bg-white/10'}`} />
              <span className={`text-xs truncate tabular-nums ${current ? 'font-bold text-gray-900 dark:text-white/90' : 'font-medium text-gray-500 dark:text-white/55'}`}>
                {i + 1} {s.label}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );

  const heading = (
    <div className="flex flex-col gap-1.5">
      <h2 className={`${isEdit ? 'text-xl' : 'text-2xl md:text-3xl'} font-extrabold tracking-tight text-gray-900 dark:text-white/90`}>
        {STEPS[step].title}
      </h2>
      <p className="text-sm text-gray-500 dark:text-white/55 break-keep">{STEPS[step].hint}</p>
    </div>
  );

  if (isEdit) {
    return (
      <ModalOverlay label="여행 설정" onEscape={onClose}>
        <div className="bg-gray-50 dark:bg-[#1c1c1e] rounded-2xl shadow-2xl w-full max-w-lg max-h-full flex flex-col overflow-hidden">
          <div className="flex-shrink-0 px-5 pt-4 pb-3 flex flex-col gap-4 border-b border-gray-100 dark:border-white/8">
            {stepper}
            {heading}
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5">{body}</div>
          <div className="flex-shrink-0 flex gap-2 px-5 py-4 border-t border-gray-100 dark:border-white/8 bg-white dark:bg-[#2c2c2e]">
            {/* 날짜는 고르는 즉시 반영되므로 '취소'가 아니라 '닫기' */}
            <Button variant="ghost" onClick={onClose} className="flex-1">닫기</Button>
            <Button variant="primary" onClick={() => commit('apply')} disabled={!canFinish} className="flex-1">적용</Button>
          </div>
        </div>
      </ModalOverlay>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-gray-50 dark:bg-[#1c1c1e]">
      <div className="mx-auto w-full max-w-xl min-h-full px-4 flex flex-col">
        <div className="pt-6 md:pt-12 flex flex-col gap-6">
          {stepper}
          {heading}
        </div>
        <div className="flex-1 py-6">{body}</div>

        {/* 하단 버튼 — 긴 단계(달력·교통편)에서도 손이 닿게 화면 아래에 붙인다 */}
        <div className="sticky bottom-0 -mx-4 px-4 py-3 bg-gray-50 dark:bg-[#1c1c1e] border-t border-gray-100 dark:border-white/8 flex flex-col gap-2">
          {step === LAST && (
            <p className="text-xs text-gray-500 dark:text-white/55 break-keep">
              AI는 {dayCount}일 일정을 장소와 이동 순서까지 채워요. 직접 만들기는 빈 일정에서 시작해요.
            </p>
          )}
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>이전</Button>
            )}
            <div className="flex-1" />
            {step === 2 && (
              <Button variant="ghost" onClick={() => { setStyles([]); setStep(3); }}>건너뛰기</Button>
            )}
            {step < LAST ? (
              <Button variant="primary" onClick={() => setStep(step + 1)} disabled={!canNext}>다음</Button>
            ) : (
              <>
                <Button variant="secondary" onClick={() => commit('manual')} disabled={!canFinish}>직접 만들기</Button>
                <Button variant="primary" onClick={() => commit('ai')} disabled={!canFinish}>AI로 일정 만들기</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
