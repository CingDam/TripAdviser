'use client';
import { useState, useEffect, useMemo } from 'react';
import { Search, Map, ClipboardList, Sparkles } from 'lucide-react';
import LeftPanel from './LeftPanel';
import TripSummaryBar from './TripSummaryBar';
import PlanContainer from './PlanContainer';
import MapContainer from './MapContainer';
import AiChatPanel from './AiChatPanel';
import PlanEditLoader from './PlanEditLoader';
import usePlanStore from '@/store/usePlanStore';
import { planHrefForCity, type PickedCity } from '@/hook/useCityAutocomplete';
import PlanSetupWizard, { SETUP_STEP, type SetupFinish } from './setup/PlanSetupWizard';
import { clearAllChatSessions } from './ai-chat/types';

type Tab = 'ai' | 'search' | 'plan' | 'map';

// AI 자동생성이 메인 여정 — AI를 첫 탭으로, 이후 다듬기(검색)→확인(일정)→지형(지도) 빈도순
const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'ai',     label: 'AI',    icon: <Sparkles size={20} /> },
  { id: 'search', label: '검색',  icon: <Search size={20} /> },
  { id: 'plan',   label: '일정',  icon: <ClipboardList size={20} /> },
  { id: 'map',    label: '지도',  icon: <Map size={20} /> },
];

interface Props {
  initialQuery: string | null;
  initialCenter: { lat: number; lng: number } | null;
  editPlanNum: number | null;
  city: string | null;
}

// 모바일 탭 활성/비활성 클래스 — visibility 사용 (display:hidden 시 구글 맵이 크기를 0으로 인식해 마커 미렌더링)
// 데스크톱(lg 이상 — 폴드 펼침·태블릿(768~1023px)은 20% 패널이 너무 좁아 모바일 탭 레이아웃 사용)에선 항상 visible + relative로 3패널 나란히 배치
const panelClass = (isActive: boolean) =>
  `absolute inset-0 lg:static lg:inset-auto lg:h-full ${
    isActive
      ? 'visible'
      : 'invisible pointer-events-none lg:visible lg:pointer-events-auto'
  }`;

export default function PlanPageClient({ initialQuery, initialCenter, editPlanNum, city }: Props) {
  // 모바일 초기 탭 — 수정 모드는 채워진 일정 확인부터, 신규는 날짜 선택이 있는 검색부터
  const [activeTab, setActiveTab] = useState<Tab>(editPlanNum ? 'plan' : 'search');
  const [isPlanCollapsed, setIsPlanCollapsed] = useState(false);
  const selectedPlace = usePlanStore((s) => s.selectedPlace);
  // 새 일정은 마법사(도시→날짜→스타일→교통·숙소)부터. 수정 모드나 이미 날짜가 잡힌 상태로 돌아오면 바로 편집 화면
  const [setupDone, setSetupDone] = useState(() => editPlanNum !== null || usePlanStore.getState().dayPlans.length > 0);
  // 여행 설정 창 — 열린 단계 번호, 닫혀 있으면 null
  const [settingsStep, setSettingsStep] = useState<number | null>(null);
  // 좌측 패널 첫 탭 — 마법사에서 '직접 만들기'를 골랐으면 검색부터
  const [leftStartTab, setLeftStartTab] = useState<'ai' | 'search' | null>(null);

  // 마법사·설정 창에서 고른 도시 — 주소(q·lat·lng)로 받은 값보다 우선한다
  const [cityChoice, setCityChoice] = useState<PickedCity | null>(null);
  const tripCity = cityChoice ? cityChoice.name : city;
  const tripQuery = cityChoice ? cityChoice.name : initialQuery;
  // 지도 중심은 객체가 바뀔 때마다 다시 맞춰지므로 도시가 바뀔 때만 새로 만든다
  const tripCenter = useMemo(
    () => (cityChoice
      ? (cityChoice.lat !== null && cityChoice.lng !== null ? { lat: cityChoice.lat, lng: cityChoice.lng } : null)
      : initialCenter),
    [cityChoice, initialCenter],
  );
  const pickedCity: PickedCity | null = tripCity
    ? { name: tripCity, lat: tripCenter?.lat ?? null, lng: tripCenter?.lng ?? null }
    : null;

  const handleCityChange = (next: PickedCity) => {
    setCityChoice(next);
    // 새로고침해도 같은 도시로 열리게 주소도 바꾼다 — 저장된 일정(?edit=)은 주소를 그대로 둔다
    if (usePlanStore.getState().currentPlanNum === null) {
      window.history.replaceState(window.history.state, '', planHrefForCity(next));
    }
  };

  // 'AI로 채우기' — 생성은 챗봇 한 곳이 맡는다. 도시를 모르면 생성할 수 없으니 도시 단계부터 연다
  const handleAutoFill = () => {
    if (!tripCity) {
      setSettingsStep(SETUP_STEP.city);
      return;
    }
    usePlanStore.getState().setPendingAutoGenerate(true);
    setActiveTab('ai');
  };

  const handleSetupFinish = (how: SetupFinish) => {
    // 새 일정이다 — 새로고침으로 남은 같은 도시의 예전 대화가 챗봇에 되살아나지 않게 비운다
    clearAllChatSessions();
    if (how === 'ai') usePlanStore.getState().setPendingAutoGenerate(true);
    const tab = how === 'manual' ? 'search' : 'ai';
    setLeftStartTab(tab);
    setActiveTab(tab);
    setSetupDone(true);
  };

  // lg(1024px) 이상 여부 — AI 챗봇 인스턴스를 데스크톱(좌측 패널)·모바일(하단 탭) 중
  // 한쪽에만 마운트하기 위함. 둘 다 마운트하면 대화 sessionStorage가 이중 기록된다
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // 마커 클릭(selectedPlace 변경) 시 모바일에서 search 탭으로 자동 전환 — 지도에서 장소 선택 후 카드가 보이도록
  useEffect(() => {
    if (selectedPlace) setActiveTab('search');
  }, [selectedPlace]);

  return (
    <div className="flex flex-col lg:flex-row w-full h-full bg-gray-50 dark:bg-[#252527]">
      {/* 화면에는 패널 제목들이 있지만 페이지 전체 제목이 없어 화면낭독기용 h1만 둔다 */}
      <h1 className="sr-only">{editPlanNum ? '여행 일정 수정' : '여행 일정 만들기'}</h1>
      {editPlanNum && <PlanEditLoader planNum={editPlanNum} onCity={setCityChoice} />}

      {!setupDone && (
        <div className="flex-1 min-h-0">
          <PlanSetupWizard mode="create" initialCity={pickedCity} onCityChange={handleCityChange} onFinish={handleSetupFinish} />
        </div>
      )}
      {settingsStep !== null && (
        <PlanSetupWizard
          mode="edit"
          initialStep={settingsStep}
          initialCity={pickedCity}
          onCityChange={handleCityChange}
          onFinish={() => setSettingsStep(null)}
          onClose={() => setSettingsStep(null)}
        />
      )}

      {/* 3패널 영역 — 모바일은 absolute로 겹쳐 두고 visibility 토글, 데스크톱은 static으로 나란히 배치 */}
      {setupDone && (
        <>
          {/* 여행 요약 — 모바일은 탭 위에 붙여 AI·검색·일정·지도 어디서든 설정을 고친다(데스크톱은 좌측 패널 안) */}
          <div className="lg:hidden flex-shrink-0">
            <TripSummaryBar city={tripCity} onOpenSettings={setSettingsStep} compact />
          </div>
          <div className="flex-1 lg:flex-1 lg:flex lg:flex-row overflow-hidden relative min-h-0">
            <div className={`${panelClass(activeTab === 'search')} lg:w-[20%] lg:min-w-[280px] lg:flex-shrink-0`}>
              <LeftPanel
                initialQuery={tripQuery}
                city={tripCity}
                isEdit={editPlanNum !== null}
                isDesktop={isDesktop}
                startTab={leftStartTab}
                onOpenSettings={setSettingsStep}
              />
            </div>
            {/* 접힌 상태에서 lg:w-10, 펼쳐진 상태에서 lg:w-[20%] — 모바일은 항상 inset-0 fullscreen */}
            <div className={`${panelClass(activeTab === 'plan')} ${isPlanCollapsed ? 'lg:w-10' : 'lg:w-[20%] lg:min-w-[280px]'} lg:flex-shrink-0 lg:transition-[width,min-width] lg:duration-300 lg:motion-reduce:transition-none`}>
              <PlanContainer isCollapsed={isPlanCollapsed} onCollapse={setIsPlanCollapsed} onOpenTripSetup={() => setSettingsStep(SETUP_STEP.transport)} onAutoFill={handleAutoFill} />
            </div>
            <div className={`${panelClass(activeTab === 'map')} lg:flex-1 lg:min-w-0`}>
              <MapContainer initialCenter={tripCenter} initialQuery={tripQuery} />
            </div>
            {/* AI 탭 — 모바일 전용. 데스크톱에서는 좌측 패널의 AI 탭으로 접근 */}
            {!isDesktop && (
              <div className={panelClass(activeTab === 'ai')}>
                <AiChatPanel key={tripCity ?? ''} city={tripCity ?? ''} />
              </div>
            )}
          </div>

          {/* 하단 탭바 — 모바일에서만 표시 */}
          <nav className="lg:hidden flex-shrink-0 flex bg-white dark:bg-[#2c2c2e] border-t border-gray-100 dark:border-white/8 safe-bottom">
            {TABS.map(({ id, label, icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex-1 flex flex-col items-center justify-center gap-1 py-3 text-xs font-medium transition-colors cursor-pointer
                    ${isActive
                      ? 'text-gray-900 dark:text-[#60A5FA]'
                      : 'text-gray-500 dark:text-white/55'
                    }`}
                >
                  {icon}
                  {label}
                </button>
              );
            })}
          </nav>
        </>
      )}
    </div>
  );
}
