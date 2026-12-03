'use client';
import { useState } from 'react';
import { Check } from 'lucide-react';
import usePlanStore, { type TripConfig } from '@/store/usePlanStore';
import Button from '@/components/common/Button';
import ModalOverlay from '@/components/common/ModalOverlay';
import type { PickedCity } from '@/hook/useCityAutocomplete';
import Calendar from '../Calender';
import CategoryIcon from '../CategoryIcon';
import TripSetupForm from '../TripSetupForm';
import { STYLE_CHIPS } from '../ai-chat/types';
import CityStep from './CityStep';

// 단계 순서가 곧 진행 순서다(도시 → 날짜 → 스타일 → 교통·숙소). 3·4단계는 건너뛸 수 있다
const STEPS = [
  { label: '어디로', title: '어디로 떠나세요?', hint: '도시를 고르면 지도와 장소 검색이 그 도시에 맞춰져요.' },
  { label: '언제', title: '언제 가세요?', hint: '출발일과 돌아오는 날을 차례로 누르세요.' },
  { label: '어떤 여행', title: '어떤 여행을 좋아하세요?', hint: '고르면 AI가 이런 곳을 더 많이 넣어요. 건너뛰어도 돼요.' },
  { label: '더 맞춤', title: '교통편·숙소·예산', hint: '넣으면 일정 앞뒤와 하루 동선이 더 정확해져요. 비워 둬도 돼요.' },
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
  const dayCount = usePlanStore((s) => s.dayPlans.length);
  const storeStyle = usePlanStore((s) => s.travelStyle);
  const tripConfig = usePlanStore((s) => s.tripConfig);
  const setTravelStyle = usePlanStore((s) => s.setTravelStyle);
  const setTripConfig = usePlanStore((s) => s.setTripConfig);
  const applyTripConfig = usePlanStore((s) => s.applyTripConfig);

  // 도시가 이미 정해져 들어왔으면(여행지 카드·메인 검색) 날짜부터 묻는다
  const [step, setStep] = useState(() => (isEdit ? initialStep ?? 0 : initialCity ? 1 : 0));
  const [city, setCity] = useState<PickedCity | null>(initialCity);
  const [style, setStyle] = useState<string | null>(storeStyle);
  // 교통·숙소는 확정할 때 한 번에 반영 — 반영(applyTripConfig)이 날짜별로 바꾼 숙소 칸까지 다시 깔기 때문
  const [tripDraft, setTripDraft] = useState<TripConfig>(tripConfig);

  // 날짜는 달력이 고르는 즉시 스토어에 들어간다(좌측 패널 달력과 같은 동작)
  const canNext = step === 0 ? city !== null : step === 1 ? dayCount > 0 : true;
  // 저장된 일정은 주소에 도시가 없을 수 있다 — 설정 창에선 도시 없이도 스타일·교통만 고칠 수 있게 한다
  const canFinish = (isEdit || city !== null) && dayCount > 0;

  const commit = (how: SetupFinish) => {
    if (!canFinish) return;
    if (city && city.name !== initialCity?.name) onCityChange(city);
    setTravelStyle(style);
    // 새 일정은 항상, 설정 창은 교통·숙소 값이 실제로 바뀌었을 때만 다시 깐다 — 반영하면 날짜별로 고친 슬롯이 초기화된다
    if (!isEdit || !sameTripConfig(tripDraft, tripConfig)) {
      setTripConfig(tripDraft);
      applyTripConfig();
    }
    onFinish(how);
  };

  const body = (
    <>
      {step === 0 && <CityStep city={city} onChange={setCity} />}

      {step === 1 && (
        <div className="flex flex-col gap-3">
          <div className="rounded-2xl bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE] dark:border-white/10 overflow-hidden [&>div]:border-b-0">
            <Calendar />
          </div>
          {isEdit && (
            <p className="text-xs text-gray-500 dark:text-white/55">날짜는 고르는 즉시 일정에 반영돼요. 범위 밖 날짜의 장소는 빠져요.</p>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {STYLE_CHIPS.map((chip) => {
            const active = style === chip.value;
            return (
              <button
                key={chip.value}
                aria-pressed={active}
                // 다시 누르면 선택 해제 — 스타일 없이 고르게 짜도록
                onClick={() => setStyle(active ? null : chip.value)}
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
              <Button variant="ghost" onClick={() => { setStyle(null); setStep(3); }}>건너뛰기</Button>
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
