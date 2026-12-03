"use client"
import { HoursWarningContext } from './hoursWarningContext';
import { usePlanWarnings } from './hooks/usePlanWarnings';
import { useNewPlaceHighlight } from './hooks/useNewPlaceHighlight';
import { useState, useMemo, ComponentProps } from 'react'
import { useRouter } from 'next/navigation'
import { ClipboardList, Sparkles, ChevronRight, Settings2, Hourglass } from 'lucide-react'
import usePlanStore, { GooglePlace } from '@/store/usePlanStore'
import PlaceDetailContainer from './PlaceDetailContainer'
import SavePlanModal from './SavePlanModal'
import TripSetupModal from './TripSetupModal'
import { useDaySort } from './hooks/useDaySort'
import { useAutoFill } from './hooks/useAutoFill'
import SlotEditModal from './SlotEditModal'
import SlotItem from './SlotItem'
import PlanDayTabs from './PlanDayTabs'
import AllDaysPlaceList from './AllDaysPlaceList'
import DayPlaceList from './DayPlaceList'
import CityInputModal from './CityInputModal'
import ClearConfirmModal from './ClearConfirmModal'
import SavedChoiceModal from './SavedChoiceModal'
import Button from '@/components/common/Button'

interface PlanContainerProps {
  isCollapsed: boolean;
  onCollapse: (v: boolean) => void;
}

const PlanContainer = ({ isCollapsed, onCollapse }: PlanContainerProps) => {
  const dayPlans             = usePlanStore((s) => s.dayPlans);
  const selectedDate         = usePlanStore((s) => s.selectedDate);
  const markSaved            = usePlanStore((s) => s.markSaved);
  const fullReset            = usePlanStore((s) => s.fullReset);
  const detailPlace          = usePlanStore((s) => s.detailPlace);
  const setDayCities         = usePlanStore((s) => s.setDayCities);
  const aiBusy               = usePlanStore((s) => s.aiBusy);

  const router = useRouter();
  const [showSaveModal, setShowSaveModal] = useState(false);
  // 저장 직후 '계속 편집 / 마이페이지로' 선택 창
  const [showSavedChoice, setShowSavedChoice] = useState(false);
  const [showTripSetup, setShowTripSetup] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showCityInput, setShowCityInput] = useState(false);
  // 슬롯 변경: 특정 날짜의 특정 슬롯 타입만 교체하는 모달
  const [slotEdit, setSlotEdit] = useState<{ date: string; slotType: NonNullable<GooglePlace['slotType']>; isBeforeSlot: boolean } | null>(null);
  const handleEditSlot: ComponentProps<typeof SlotItem>['onEditSlot'] = (date, slotType, isBeforeSlot) => setSlotEdit({ date, slotType, isBeforeSlot });

  const isAllView = selectedDate === 'all';
  const currentPlaces = useMemo(
    () => isAllView
      ? dayPlans.flatMap((d) => d.places)
      : dayPlans.find((d) => d.date === selectedDate)?.places ?? [],
    [isAllView, dayPlans, selectedDate],
  );

  // 슬롯이 아닌 일반 장소만 — AI 정렬·드래그 대상
  const normalPlaces = useMemo(
    () => currentPlaces.filter((p) => !p.slotType),
    [currentPlaces],
  );
  const { hoursWarnings, loadByDate } = usePlanWarnings(isAllView, dayPlans, selectedDate);
  const selectedLoad = isAllView ? null : loadByDate[selectedDate];

  const hasEmptyNormalDay = dayPlans.some((d) => d.places.filter((p) => !p.slotType).length === 0);
  const canSortSelectedDay = !isAllView && normalPlaces.length >= 2;

  // 정렬·AI로 채우기 동작은 훅으로 분리 — 이 컴포넌트는 화면과 상호작용 연결만 맡는다
  const { isSorting, handleSort } = useDaySort(selectedDate, currentPlaces);
  const { isGenerating, generateProgress, handleGenerate } = useAutoFill();

  const newPlaceId = useNewPlaceHighlight(currentPlaces, isAllView);

  if (isCollapsed) {
    return (
      // 접힌 상태 — 얇은 세로 탭만 표시, 클릭 시 펼침 (데스크톱 전용 — 모바일에선 접기 버튼이 숨겨져 진입 불가)
      <div
        className="h-full hidden lg:flex flex-col items-center justify-center bg-white dark:bg-[#2c2c2e] border-r border-gray-100 dark:border-white/8 w-full cursor-pointer group transition-colors hover:bg-[#EFF6FF] dark:hover:bg-[#2563EB]/8 relative overflow-hidden"
        onClick={() => onCollapse(false)}
        title="일정 패널 펼치기"
      >
        {/* 호버 시 좌측 강조 바 — 클릭 영역임을 시각적으로 안내 */}
        <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-transparent group-hover:bg-[#2563EB] dark:group-hover:bg-[#3B82F6] transition-colors" />
        <div className="flex flex-col items-center gap-3 text-gray-500 dark:text-white/55 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors">
          <ChevronRight size={16} />
          {/* 세로 텍스트 */}
          <span className="text-xs font-semibold tracking-widest" style={{ writingMode: 'vertical-rl' }}>
            일정
          </span>
          {/* 장소 개수 뱃지 */}
          {currentPlaces.length > 0 && (
            <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold flex items-center justify-center">
              {currentPlaces.length}
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#2c2c2e] border-r border-gray-100 dark:border-white/8 relative">

      {/* AI 작업 중 스피너 오버레이 — aiBusy는 챗봇 자동생성까지 포함하는 전역 잠금 */}
      {aiBusy && (
        <div className="absolute inset-0 bg-white/75 dark:bg-black/60 flex flex-col items-center justify-center z-10 gap-3">
          <div className="w-9 h-9 border-4 border-[#DBEAFE] dark:border-[#1e3a5f] border-t-[#2563EB] rounded-full animate-spin" />
          <span className="text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">
            {isSorting ? 'AI 정렬 중...' : isGenerating ? (generateProgress ?? 'AI 일정 생성 중...') : 'AI가 일정을 만드는 중...'}
          </span>
        </div>
      )}

      {/* Day 탭 */}
      <PlanDayTabs onCollapse={onCollapse} />

      {/* 장소 목록 */}
      <HoursWarningContext.Provider value={hoursWarnings}>
      <div className="flex-1 overflow-y-auto px-3 pt-3">
        {/* 하루 과밀 경고 — 선택한 날 */}
        {selectedLoad?.warning && (
          <p role="status" className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200 break-keep">
            <Hourglass size={14} className="mt-0.5 shrink-0" aria-hidden />
            {selectedLoad.warning}
          </p>
        )}
        {/* 빈 상태 */}
        {currentPlaces.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-2 px-6 text-center break-keep">
            <ClipboardList size={36} strokeWidth={1.5} className="text-[#0f172a]/40 dark:text-white/40" aria-hidden />
            <p className="text-sm font-semibold text-[#0f172a] dark:text-white/90">
              {dayPlans.length === 0 ? '출발일과 도착일을 먼저 골라 주세요' : '아직 담은 장소가 없어요'}
            </p>
            <p className="text-xs leading-relaxed text-[#0f172a]/65 dark:text-white/55">
              {dayPlans.length === 0
                ? '날짜를 고르면 Day별 일정 칸이 생겨요.'
                : '검색 탭에서 일정추가를 누르거나, AI 탭에서 챗봇에게 부탁해 보세요.'}
            </p>
          </div>
        )}

        {isAllView
          ? <AllDaysPlaceList loadByDate={loadByDate} onEditSlot={handleEditSlot} />
          : <DayPlaceList currentPlaces={currentPlaces} normalPlaces={normalPlaces} newPlaceId={newPlaceId} onEditSlot={handleEditSlot} />
        }
      </div>
      </HoursWarningContext.Provider>

      {/* FAB: AI 정렬 — 날짜 선택 + 일반 장소 2개 이상 + 작업 중이 아닐 때만 표시 */}
      {canSortSelectedDay && !isSorting && !isGenerating && (
        <button
          onClick={handleSort}
          title="AI 자동 정렬"
          className="absolute bottom-16 right-4 w-12 h-12 rounded-full bg-gray-900 hover:bg-gray-700 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] active:scale-[0.97] text-white text-lg shadow-xl flex items-center justify-center transition-press cursor-pointer z-10"
          style={{ boxShadow: '0 4px 20px rgba(0,0,0,0.25)' }}
        >
          <Sparkles size={20} />
        </button>
      )}

      {/* FAB: AI 일정 자동생성 — 빈 날짜가 있고 현재 날짜를 정렬할 수 없을 때 표시 */}
      {hasEmptyNormalDay && !canSortSelectedDay && !isGenerating && !isSorting && (
        <button
          onClick={() => {
            setDayCities({});
            setShowCityInput(true);
          }}
          title="AI로 일정 채우기"
          className="absolute bottom-16 right-4 w-auto px-4 h-12 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#2563EB] active:scale-[0.97] text-white text-sm font-bold shadow-xl flex items-center gap-2 transition-press cursor-pointer z-10"
          style={{ boxShadow: '0 4px 20px rgba(37,99,235,0.35)' }}
        >
          <Sparkles size={16} />
          AI로 채우기
        </button>
      )}

      {/* 날짜별 도시 입력 모달 */}
      {showCityInput && (
        <CityInputModal
          onClose={() => setShowCityInput(false)}
          onGenerate={() => {
            setShowCityInput(false);
            void handleGenerate();
          }}
        />
      )}

      {/* 하단 버튼 — 날짜가 없으면 누를 게 없으므로 통째로 숨긴다 */}
      {dayPlans.length > 0 && (
      <div className="flex gap-2 p-3 border-t border-gray-100 dark:border-white/8">
        {/* 여행 설정 버튼 — 날짜가 설정된 경우에만 표시 */}
        {dayPlans.length > 0 && (
          <button
            onClick={() => setShowTripSetup(true)}
            title="공항·호텔 설정"
            className="p-2 rounded-xl border border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/55 hover:border-[#2563EB]/40 hover:text-[#2563EB] dark:hover:border-[#3B82F6]/40 dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
          >
            <Settings2 size={16} />
          </button>
        )}
        {/* 지울 장소가 있을 때만 초기화 */}
        {currentPlaces.length > 0 && (
          <Button
            variant="danger"
            onClick={() => setShowClearConfirm(true)}
            className="flex-1"
          >
            {isAllView ? '전체 초기화' : '오늘 초기화'}
          </Button>
        )}
        {/* 장소가 하나라도 있을 때만 저장 버튼 표시 */}
        {dayPlans.some((d) => d.places.length > 0) && (
          <Button
            variant="primary"
            onClick={() => setShowSaveModal(true)}
            className="flex-1"
          >
            저장
          </Button>
        )}
      </div>
      )}

      {/* 장소 상세 패널 */}
      {detailPlace && <PlaceDetailContainer />}

      {/* 여행 기본 설정 모달 */}
      {showTripSetup && <TripSetupModal onClose={() => setShowTripSetup(false)} />}

      {/* 슬롯 개별 변경 모달 */}
      {slotEdit && (
        <SlotEditModal
          date={slotEdit.date}
          slotType={slotEdit.slotType}
          isBeforeSlot={slotEdit.isBeforeSlot}
          onClose={() => setSlotEdit(null)}
        />
      )}

      {/* 저장 모달 */}
      {showSaveModal && (
        <SavePlanModal
          onClose={() => setShowSaveModal(false)}
          onSaved={(meta) => {
            setShowSaveModal(false);
            // 저장 뒤에도 편집을 이어 간다 — 다음 저장은 수정(PUT)이 된다
            markSaved(meta.planNum, meta.planName, meta.isPublic, meta.cityNum);
            // 새로고침해도 이 일정을 다시 열도록 주소만 ?edit=로 바꾼다. router.replace는 편집 로더를 다시 돌려
            // DB 값으로 덮어써 화면 전용 정보(시간대·이동수단·카테고리)가 사라지므로 history로만 바꾼다
            window.history.replaceState(window.history.state, '', `/plan?edit=${meta.planNum}`);
            setShowSavedChoice(true);
          }}
        />
      )}

      {/* 저장 후 이어서 편집할지 묻는 창 */}
      {showSavedChoice && (
        <SavedChoiceModal
          onStay={() => setShowSavedChoice(false)}
          onLeave={() => {
            // 방금 저장해 잃을 것이 없다 — 이탈 확인 없이 정리하고 이동
            fullReset();
            router.push('/mypage');
          }}
        />
      )}

      {/* 초기화 확인 모달 */}
      {showClearConfirm && (
        <ClearConfirmModal
          isAllView={isAllView}
          currentPlaces={currentPlaces}
          onClose={() => setShowClearConfirm(false)}
        />
      )}
    </div>
  );
};

export default PlanContainer;
