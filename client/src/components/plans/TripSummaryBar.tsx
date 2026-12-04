'use client';
import { useMemo } from 'react';
import { CalendarDays, MapPin, Settings2 } from 'lucide-react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import usePlanStore from '@/store/usePlanStore';
import { DAY_CITY_SKIP } from './setup/dayCityAssign';
import { SETUP_STEP } from './setup/PlanSetupWizard';
import { styleLabel } from './ai-chat/types';

interface Props {
  city: string | null;
  // 도시·날짜·스타일·교통 설정 창 열기 — SETUP_STEP 단계로 바로 연다
  onOpenSettings: (step: number) => void;
  // 모바일 — 탭 위에 한 줄로. 데스크톱 좌측 패널은 두 줄(도시·스타일 / 날짜)
  compact?: boolean;
}

// 현재 여행 설정 요약 — 도시·스타일·날짜를 한 묶음으로 보이고, 고치는 입구는 '여행 설정' 창 하나다.
// 모바일은 탭(AI·검색·일정·지도) 위에 붙여 어느 탭에서든 설정을 고칠 수 있게 한다(예전엔 검색 탭에만 있었다)
export default function TripSummaryBar({ city, onOpenSettings, compact = false }: Props) {
  const travelStyle = usePlanStore((s) => s.travelStyle);
  const aiBusy = usePlanStore((s) => s.aiBusy);
  const dayCities = usePlanStore((s) => s.dayCities);
  const currentPlanName = usePlanStore((s) => s.currentPlanName);
  const startDate = usePlanStore((s) => s.currentStartDate);
  const endDate = usePlanStore((s) => s.currentEndDate);

  // 현재 여행지 라벨 — 일정에 기록된 도시(다도시면 전부) → URL 도시(신규 진입) → 일정 이름(수정 모드) 순
  const tripLabel = useMemo(() => {
    const plannedCities = [...new Set(Object.values(dayCities).filter((c) => c && c !== DAY_CITY_SKIP))];
    return plannedCities.length > 0 ? plannedCities.join(' · ') : city || currentPlanName;
  }, [dayCities, city, currentPlanName]);

  // 날짜 요약 — '12월 10일–13일 · 3박 4일'(달이 바뀌면 '12월 30일–1월 2일'). 요일은 뺀다
  const dateLabel = useMemo(() => {
    if (!startDate || !endDate) return null;
    const from = parseISO(startDate);
    const to = parseISO(endDate);
    const nights = differenceInCalendarDays(to, from);
    const end = format(to, from.getMonth() === to.getMonth() ? 'd일' : 'M월 d일');
    const range = nights === 0 ? format(from, 'M월 d일') : `${format(from, 'M월 d일')}–${end}`;
    return `${range} · ${nights === 0 ? '당일' : `${nights}박 ${nights + 1}일`}`;
  }, [startDate, endDate]);

  const cityLabel = (
    <span className="truncate">
      {tripLabel ? (
        <span className="font-semibold text-gray-900 dark:text-white/90">{tripLabel}</span>
      ) : (
        <span className="text-gray-500 dark:text-white/55">여행지 미설정</span>
      )}
      {travelStyle && <span className="text-gray-500 dark:text-white/55"> · {styleLabel(travelStyle)}</span>}
    </span>
  );

  // 날짜 — 누르면 설정 창의 날짜 단계로. 자동생성 중엔 날짜가 바뀌면 일정이 깨져 잠근다
  const dateButton = (
    <button
      onClick={() => onOpenSettings(SETUP_STEP.dates)}
      disabled={aiBusy}
      className="-ml-1 self-start max-w-full flex items-center gap-2 px-1 min-h-11 rounded-md text-xs whitespace-nowrap text-gray-600 dark:text-white/65 hover:text-[#2563EB] dark:hover:text-[#60A5FA] tabular-nums transition-colors cursor-pointer disabled:cursor-not-allowed text-left"
    >
      <CalendarDays size={14} className="flex-shrink-0" />
      {dateLabel ?? '날짜 정하기'}
    </button>
  );

  const settingsButton = (
    <button
      onClick={() => onOpenSettings(SETUP_STEP.city)}
      // 자동생성 중엔 날짜·교통 반영이 겹치면 일정이 깨진다
      disabled={aiBusy}
      className="flex-shrink-0 h-11 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-white dark:hover:bg-white/8 transition-colors cursor-pointer"
    >
      <Settings2 size={14} />
      여행 설정
    </button>
  );

  if (compact) {
    // 좁은 화면 한 줄 — 도시는 줄어들고 날짜·설정 버튼은 그대로 보인다
    return (
      <div className="flex items-center gap-1 pl-4 pr-1.5 border-b border-gray-100 dark:border-white/8 bg-[#EFF6FF]/60 dark:bg-[#252527]">
        <MapPin size={14} className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0" />
        <p className="flex-1 min-w-0 flex items-center gap-1 text-sm">
          {cityLabel}
        </p>
        <div className="flex-shrink-0">{dateButton}</div>
        {settingsButton}
      </div>
    );
  }

  return (
    <div className="flex items-start gap-1 pl-4 pr-1.5 py-1 border-b border-gray-100 dark:border-white/8 bg-[#EFF6FF]/60 dark:bg-[#252527]">
      <div className="flex-1 min-w-0 pt-1.5 flex flex-col">
        <p className="flex items-center gap-2 text-sm min-w-0">
          <MapPin size={14} className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0" />
          {cityLabel}
        </p>
        {dateButton}
      </div>
      {settingsButton}
    </div>
  );
}
