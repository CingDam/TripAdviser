'use client';
import { useEffect, useState } from 'react';
import { Search, Sparkles } from 'lucide-react';
import usePlanStore from '@/store/usePlanStore';
import SearchContainer from './SearchContainer';
import AiChatPanel from './AiChatPanel';
import TripSummaryBar from './TripSummaryBar';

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

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#2c2c2e] border-r border-gray-100 dark:border-white/8 shadow-sm relative">
      {/* 현재 여행 설정 요약 — 데스크톱 전용. 모바일은 탭 위 한 줄(PlanPageClient)에서 모든 탭에 보인다 */}
      <div className="hidden lg:block">
        <TripSummaryBar city={city} onOpenSettings={onOpenSettings} />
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
