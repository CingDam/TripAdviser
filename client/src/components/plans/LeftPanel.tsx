'use client';
import { DAY_CITY_SKIP } from './setup/dayCityAssign';
import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, MapPin, Search, Settings2, Sparkles } from 'lucide-react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import usePlanStore from '@/store/usePlanStore';
import SearchContainer from './SearchContainer';
import AiChatPanel from './AiChatPanel';
import { SETUP_STEP } from './setup/PlanSetupWizard';
import { styleLabel } from './ai-chat/types';

type LeftTab = 'ai' | 'search';

interface Props {
  initialQuery: string | null;
  city: string | null;
  // 수정 모드 — 장소가 비동기로 곧 채워지므로 처음부터 검색 탭으로 시작
  isEdit: boolean;
  // md 이상 여부 — 모바일은 하단 탭바에 AI 인스턴스가 따로 있어
  // 좌측 패널 AI 탭을 마운트하면 대화 sessionStorage 이중 기록이 생긴다
  isDesktop: boolean;
  // 새 일정 마법사가 정한 첫 탭 — 없으면 일정 유무로 정한다
  startTab: LeftTab | null;
  // 도시·날짜·스타일·교통 설정 창 열기 — SETUP_STEP 단계로 바로 연다
  onOpenSettings: (step: number) => void;
}

const LeftPanel = ({ initialQuery, city, isEdit, isDesktop, startTab, onOpenSettings }: Props) => {
  const travelStyle       = usePlanStore((s) => s.travelStyle);
  const aiBusy            = usePlanStore((s) => s.aiBusy);
  const dayCities         = usePlanStore((s) => s.dayCities);
  const currentPlanName   = usePlanStore((s) => s.currentPlanName);
  const startDate         = usePlanStore((s) => s.currentStartDate);
  const endDate           = usePlanStore((s) => s.currentEndDate);

  // 현재 여행지 라벨 — 일정에 기록된 도시(다도시면 전부) → URL 도시(신규 진입) → 일정 이름(수정 모드) 순
  // 스토어 구독이 많아 리렌더가 잦은 컴포넌트라 useMemo로 재계산 억제
  const tripLabel = useMemo(() => {
    const plannedCities = [...new Set(Object.values(dayCities).filter((c) => c && c !== DAY_CITY_SKIP))];
    return plannedCities.length > 0 ? plannedCities.join(' · ') : city || currentPlanName;
  }, [dayCities, city, currentPlanName]);

  // 초기 탭 — 일정이 비어있으면 AI(자동생성 유도), 채워져 있으면 검색(다듬기).
  // 세션 도중 자동 전환은 하지 않는다 — 사용자가 보던 탭을 뺏지 않기 위해
  const [tab, setTab] = useState<LeftTab>(() => {
    if (startTab) return startTab;
    const hasPlaces = usePlanStore.getState().dayPlans.some((d) => d.places.length > 0);
    return isEdit || hasPlaces ? 'search' : 'ai';
  });

  // 'AI로 채우기' 요청이 오면 AI 탭으로 — 생성을 맡은 챗봇 패널이 마운트돼야 요청을 받는다
  const pendingAutoGenerate = usePlanStore((s) => s.pendingAutoGenerate);
  useEffect(() => {
    if (pendingAutoGenerate) setTab('ai');
  }, [pendingAutoGenerate]);

  const showAi = isDesktop && tab === 'ai';

  // 날짜 요약 — '12월 10일–13일 · 3박 4일'(달이 바뀌면 '12월 30일–1월 2일'). 좌측 패널(280px)에서 한 줄에 들어가게
  // 요일은 뺀다. 고치려면 설정 창의 날짜 단계로
  const dateLabel = useMemo(() => {
    if (!startDate || !endDate) return null;
    const from = parseISO(startDate);
    const to = parseISO(endDate);
    const nights = differenceInCalendarDays(to, from);
    const end = format(to, from.getMonth() === to.getMonth() ? 'd일' : 'M월 d일');
    const range = nights === 0 ? format(from, 'M월 d일') : `${format(from, 'M월 d일')}–${end}`;
    return `${range} · ${nights === 0 ? '당일' : `${nights}박 ${nights + 1}일`}`;
  }, [startDate, endDate]);

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#2c2c2e] border-r border-gray-100 dark:border-white/8 shadow-sm relative">
      {/* 현재 여행 설정 — 도시·스타일·날짜를 한 묶음으로 보이고, 고치는 입구는 '여행 설정' 창 하나다.
          AI 탭에선 검색바가 없어 어떤 도시 일정인지 안 보이므로 탭 공통 영역에 둔다 */}
      <div className="flex items-start gap-1 pl-4 pr-1.5 py-1 border-b border-gray-100 dark:border-white/8 bg-[#EFF6FF]/60 dark:bg-[#252527]">
        <div className="flex-1 min-w-0 pt-1.5 flex flex-col">
          <p className="flex items-center gap-2 text-sm min-w-0">
            <MapPin size={14} className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0" />
            <span className="truncate">
              {tripLabel ? (
                <span className="font-semibold text-gray-900 dark:text-white/90">{tripLabel}</span>
              ) : (
                <span className="text-gray-500 dark:text-white/55">여행지 미설정</span>
              )}
              {travelStyle && (
                <span className="text-gray-500 dark:text-white/55"> · {styleLabel(travelStyle)}</span>
              )}
            </span>
          </p>
          {/* 날짜 줄 — 누르면 설정 창의 날짜 단계로. 자동생성 중엔 날짜가 바뀌면 일정이 깨져 잠근다 */}
          <button
            onClick={() => onOpenSettings(SETUP_STEP.dates)}
            disabled={aiBusy}
            className="-ml-1 self-start max-w-full flex items-center gap-2 px-1 min-h-11 rounded-md text-xs whitespace-nowrap text-gray-600 dark:text-white/65 hover:text-[#2563EB] dark:hover:text-[#60A5FA] tabular-nums transition-colors cursor-pointer disabled:cursor-not-allowed text-left"
          >
            <CalendarDays size={14} className="flex-shrink-0" />
            {dateLabel ?? '날짜 정하기'}
          </button>
        </div>
        <button
          onClick={() => onOpenSettings(SETUP_STEP.city)}
          // 자동생성 중엔 날짜·교통 반영이 겹치면 일정이 깨진다
          disabled={aiBusy}
          className="flex-shrink-0 h-11 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-white dark:hover:bg-white/8 transition-colors cursor-pointer"
        >
          <Settings2 size={14} />
          여행 설정
        </button>
      </div>

      {/* AI/검색 탭 — 데스크톱 전용. 모바일은 하단 탭바에서 AI로 진입한다 */}
      <div className="hidden lg:flex border-b border-gray-100 dark:border-white/8 flex-shrink-0">
        {([
          { id: 'ai' as LeftTab, label: 'AI 도우미', icon: <Sparkles size={13} /> },
          { id: 'search' as LeftTab, label: '검색', icon: <Search size={13} /> },
        ]).map(({ id, label, icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer
              ${tab === id
                ? 'text-[#2563EB] dark:text-[#60A5FA] border-b-2 border-[#2563EB] dark:border-[#60A5FA]'
                : 'text-gray-500 dark:text-white/55 hover:text-gray-600 dark:hover:text-white/50'
              }`}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>

      {/* AI 탭 — 전환 시 언마운트돼도 대화는 sessionStorage로 복원된다 */}
      {showAi && (
        <div className="flex-1 min-h-0">
          <AiChatPanel key={city ?? ''} city={city ?? ''} />
        </div>
      )}

      {/* 검색 탭 — 항상 마운트 유지(지도 이동 검색 결과 수신), AI 탭일 땐 숨김 */}
      <div className={`flex-1 min-h-0 ${showAi ? 'hidden' : 'flex flex-col'}`}>
        <SearchContainer initialQuery={initialQuery} />
      </div>
    </div>
  );
};

export default LeftPanel;
