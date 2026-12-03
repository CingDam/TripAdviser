'use client';
import { useMemo, useState } from 'react';
import { MapPin, Search, Settings2, Sparkles } from 'lucide-react';
import usePlanStore from '@/store/usePlanStore';
import Calendar from './Calender';
import SearchContainer from './SearchContainer';
import AiChatPanel from './AiChatPanel';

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
  // 도시·날짜·스타일·교통 설정 창 열기
  onOpenSettings: () => void;
}

const LeftPanel = ({ initialQuery, city, isEdit, isDesktop, startTab, onOpenSettings }: Props) => {
  const calendarResetKey  = usePlanStore((s) => s.calendarResetKey);
  const travelStyle       = usePlanStore((s) => s.travelStyle);
  const aiBusy            = usePlanStore((s) => s.aiBusy);
  const dayCities         = usePlanStore((s) => s.dayCities);
  const currentPlanName   = usePlanStore((s) => s.currentPlanName);

  // 현재 여행지 라벨 — 일정에 기록된 도시(다도시면 전부) → URL 도시(신규 진입) → 일정 이름(수정 모드) 순
  // 스토어 구독이 많아 리렌더가 잦은 컴포넌트라 useMemo로 재계산 억제
  const tripLabel = useMemo(() => {
    const plannedCities = [...new Set(Object.values(dayCities).filter((c) => c && c !== '_skip'))];
    return plannedCities.length > 0 ? plannedCities.join(' · ') : city || currentPlanName;
  }, [dayCities, city, currentPlanName]);

  // 초기 탭 — 일정이 비어있으면 AI(자동생성 유도), 채워져 있으면 검색(다듬기).
  // 세션 도중 자동 전환은 하지 않는다 — 사용자가 보던 탭을 뺏지 않기 위해
  const [tab, setTab] = useState<LeftTab>(() => {
    if (startTab) return startTab;
    const hasPlaces = usePlanStore.getState().dayPlans.some((d) => d.places.length > 0);
    return isEdit || hasPlaces ? 'search' : 'ai';
  });

  const showAi = isDesktop && tab === 'ai';

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#2c2c2e] border-r border-gray-100 dark:border-white/8 shadow-sm relative">
      {/* 현재 여행 설정 — AI 탭에선 검색바가 없어 어떤 도시 일정인지 보이지 않으므로 공통 영역에 표시. 누르면 마법사 단계를 다시 고친다 */}
      <div className="flex items-center gap-2 pl-4 pr-1.5 py-1 border-b border-gray-100 dark:border-white/8 bg-[#EFF6FF]/60 dark:bg-[#252527]">
        <MapPin size={14} className="text-[#2563EB] dark:text-[#60A5FA] flex-shrink-0" />
        <span className="flex-1 min-w-0 truncate text-sm">
          {tripLabel ? (
            <span className="font-semibold text-gray-900 dark:text-white/90">{tripLabel}</span>
          ) : (
            <span className="text-gray-500 dark:text-white/55">여행지 미설정</span>
          )}
          {travelStyle && (
            <span className="text-gray-500 dark:text-white/55"> · {travelStyle.replace(' 위주', '')}</span>
          )}
        </span>
        <button
          onClick={onOpenSettings}
          // 자동생성 중엔 날짜·교통 반영이 겹치면 일정이 깨진다 — 아래 달력 잠금과 같은 이유
          disabled={aiBusy}
          className="flex-shrink-0 h-11 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-white dark:hover:bg-white/8 transition-colors cursor-pointer"
        >
          <Settings2 size={14} />
          여행 설정
        </button>
      </div>

      {/* 날짜 — 탭 공통 영역. AI 자동생성도 날짜가 필수 입력이라 어느 탭에서든 보여야 한다 */}
      <div className="relative">
        <Calendar key={calendarResetKey} />
        {/* AI 작업 중 날짜 변경 차단 — 자동생성 도중 resetDayPlans가 겹치면 일정이 깨진다 */}
        {aiBusy && <div className="absolute inset-0 z-10 bg-white/60 dark:bg-black/40 cursor-not-allowed" />}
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
