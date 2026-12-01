"use client"
import CategoryIcon from './CategoryIcon';
import { HoursWarningContext } from './hoursWarningContext';
import { useOpeningHours } from './hooks/useOpeningHours';
import { hoursConflict } from '@/utils/openingHours';
import { dayLoad } from '@/utils/dayLoad';
import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { ClipboardList, Sparkles, ChevronLeft, ChevronRight, Settings2, Hourglass } from 'lucide-react'
import usePlanStore, { GooglePlace } from '@/store/usePlanStore'
import PlaceDetailContainer from './PlaceDetailContainer'
import SavePlanModal from './SavePlanModal'
import TripSetupModal from './TripSetupModal'
import ModalOverlay from '@/components/common/ModalOverlay'
import { arrangeWithSlots } from '@/utils/slotLayout'
import { useDaySort } from './hooks/useDaySort'
import { useAutoFill } from './hooks/useAutoFill'
import SlotEditModal from './SlotEditModal'
import SlotItem from './SlotItem'
import PlaceItem, { SortablePlaceItem } from './PlaceItem'
import { placeKey } from '@/utils/placeKey'
import { DAY_COLORS, getDayColor } from '@/constants/dayColors'
import Button from '@/components/common/Button'
import {
  DndContext,
  closestCenter,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable'

// AI 자동생성 카테고리 표시 순서 및 라벨
const CATEGORY_ORDER = ['관광지', '자연', '문화', '식당', '카페', '쇼핑'];

interface PlanContainerProps {
  isCollapsed: boolean;
  onCollapse: (v: boolean) => void;
}

const PlanContainer = ({ isCollapsed, onCollapse }: PlanContainerProps) => {
  const dayPlans             = usePlanStore((s) => s.dayPlans);
  const selectedDate         = usePlanStore((s) => s.selectedDate);
  const setSelectedDate      = usePlanStore((s) => s.setSelectedDate);
  const searchParams         = usePlanStore((s) => s.searchParams);
  const removePlaceFromDayPlan = usePlanStore((s) => s.removePlaceFromDayPlan);
  const updatePlaceMemo = usePlanStore((s) => s.updatePlaceMemo);
  const clearDayPlans        = usePlanStore((s) => s.clearDayPlans);
  const reorderDayPlan       = usePlanStore((s) => s.reorderDayPlan);
  const fullReset            = usePlanStore((s) => s.fullReset);
  const detailPlace          = usePlanStore((s) => s.detailPlace);
  const setDetailPlace       = usePlanStore((s) => s.setDetailPlace);
  const dayCities            = usePlanStore((s) => s.dayCities);
  const setDayCities         = usePlanStore((s) => s.setDayCities);
  const aiBusy               = usePlanStore((s) => s.aiBusy);

  const router = useRouter();
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showTripSetup, setShowTripSetup] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showCityInput, setShowCityInput] = useState(false);
  // 슬롯 변경: 특정 날짜의 특정 슬롯 타입만 교체하는 모달
  const [slotEdit, setSlotEdit] = useState<{ date: string; slotType: NonNullable<GooglePlace['slotType']>; isBeforeSlot: boolean } | null>(null);
  const [newPlaceId, setNewPlaceId] = useState<string | null>(null);
  // 이전 places 길이를 기억해 새로 추가된 항목만 애니메이션 트리거
  const prevPlacesLengthRef = useRef<number>(0);

  // MouseSensor: 데스크톱 — 8px 이동 후 활성화해 클릭(상세 보기)과 구분
  // TouchSensor: 모바일 — 250ms 길게 누르면 활성화. 그냥 쓸어내리면 리스트 스크롤로 동작한다
  //   (PointerSensor는 모바일에서 브라우저가 터치를 스크롤로 가져가 pointercancel로 드래그가 끊김)
  // KeyboardSensor: 키보드 접근성 지원
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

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
  // 영업시간 충돌 — 시간대(AI 정렬 결과)가 붙은 장소만 영업시간을 조회해 그 시간대에 문을 여는지 본다
  const visibleDays = useMemo(
    () => (isAllView ? dayPlans : dayPlans.filter((d) => d.date === selectedDate)),
    [isAllView, dayPlans, selectedDate],
  );
  const hoursIds = useMemo(
    () => [...new Set(visibleDays.flatMap((d) => d.places.filter((p) => p.timeSlot && !p.slotType).map((p) => p.place_id)))],
    [visibleDays],
  );
  const hoursById = useOpeningHours(hoursIds);
  const hoursWarnings = useMemo(() => {
    const out: Record<string, string> = {};
    for (const d of visibleDays)
      for (const p of d.places) {
        const msg = hoursConflict(hoursById[p.place_id], d.date, p.timeSlot);
        // 같은 장소가 두 번 있어도 시간대가 다를 수 있어 항목별로 둔다
        if (msg) out[placeKey(p)] = msg;
      }
    return out;
  }, [visibleDays, hoursById]);

  // 하루 과밀 경고 — 이동시간(직선거리 추정) 합과 장소 수
  const useCar = usePlanStore((s) => s.tripConfig.useCar);
  const loadByDate = useMemo(
    () => Object.fromEntries(visibleDays.map((d) => [d.date, dayLoad(d.places, useCar)])),
    [visibleDays, useCar],
  );
  const selectedLoad = isAllView ? null : loadByDate[selectedDate];

  const hasEmptyNormalDay = dayPlans.some((d) => d.places.filter((p) => !p.slotType).length === 0);
  const canSortSelectedDay = !isAllView && normalPlaces.length >= 2;

  // 정렬·AI로 채우기 동작은 훅으로 분리 — 이 컴포넌트는 화면과 상호작용 연결만 맡는다
  const { isSorting, handleSort } = useDaySort(selectedDate, currentPlaces);
  const { isGenerating, generateProgress, handleGenerate } = useAutoFill();

  // 새 장소가 추가됐을 때 마지막 항목에 애니메이션 트리거 — 300ms 후 초기화
  useEffect(() => {
    const prev = prevPlacesLengthRef.current;
    if (!isAllView && currentPlaces.length > prev) {
      const added = currentPlaces[currentPlaces.length - 1];
      setNewPlaceId(placeKey(added));
      const timer = setTimeout(() => setNewPlaceId(null), 300);
      prevPlacesLengthRef.current = currentPlaces.length;
      return () => clearTimeout(timer);
    }
    prevPlacesLengthRef.current = currentPlaces.length;
  }, [currentPlaces, isAllView]);

  // 드래그 종료 — 슬롯이 아닌 일반 장소만 재정렬, 슬롯은 앞뒤 위치 유지
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || isAllView) return;
    const oldIndex = normalPlaces.findIndex((p) => placeKey(p) === active.id);
    const newIndex = normalPlaces.findIndex((p) => placeKey(p) === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(normalPlaces, oldIndex, newIndex);

    const dayIndex = dayPlans.findIndex((d) => d.date === selectedDate);
    reorderDayPlan(selectedDate, arrangeWithSlots(currentPlaces, reordered, dayIndex, dayPlans.length));
  };

  const currentDayColor = selectedDate && selectedDate !== 'all' ? getDayColor(selectedDate, dayPlans) : DAY_COLORS[0];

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
      <div className="flex items-center gap-2 px-3 py-2.5 overflow-x-auto border-b border-gray-100 dark:border-white/8 flex-shrink-0">
        <button
          onClick={() => setSelectedDate('all')}
          className={`px-3 py-1.5 rounded-xl text-sm font-medium whitespace-nowrap transition-surface cursor-pointer
            ${isAllView
              ? 'bg-gray-900 text-white dark:bg-[#2563EB] shadow-sm'
              : 'bg-gray-100 dark:bg-white/8 text-gray-600 dark:text-white/50 hover:bg-gray-200 dark:hover:bg-white/12'
            }`}
        >
          전체보기
        </button>
        {dayPlans.map((day, index) => {
          const dayColor = getDayColor(day.date, dayPlans);
          const isActive = selectedDate === day.date;
          return (
            <button
              key={day.date}
              onClick={() => setSelectedDate(day.date)}
              className={`px-3 py-1.5 rounded-xl text-sm font-medium whitespace-nowrap transition-surface cursor-pointer
                ${isActive
                  ? 'text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-white/8 text-gray-600 dark:text-white/50 hover:bg-gray-200 dark:hover:bg-white/12'
                }`}
              style={isActive ? { background: dayColor, boxShadow: `0 2px 8px ${dayColor}55` } : undefined}
            >
              Day {index + 1}
            </button>
          );
        })}
        {/* 접기 버튼 — 데스크톱 전용, 탭 오른쪽 끝 고정 */}
        <button
          onClick={() => onCollapse(true)}
          className="hidden lg:block ml-auto flex-shrink-0 p-1 rounded-xl text-gray-500 dark:text-white/55 hover:text-gray-800 dark:hover:text-[#60A5FA] hover:bg-gray-100 dark:hover:bg-white/8 transition-colors cursor-pointer"
          title="패널 접기"
        >
          <ChevronLeft size={16} />
        </button>
      </div>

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
          ? dayPlans.map((day, dayIndex) => {
              const dayColor = getDayColor(day.date, dayPlans);
              let normalIdx = 0;
              return (
                <div key={day.date} className="mb-5">
                  <div
                    className="text-xs font-bold mb-2.5 pb-1.5 border-b"
                    style={{ color: dayColor, borderColor: dayColor + '33' }}
                  >
                    Day {dayIndex + 1} · {day.date}
                  </div>
                  {loadByDate[day.date]?.warning && (
                    <p className="-mt-1 mb-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300 break-keep">
                      <Hourglass size={12} className="mt-0.5 shrink-0" aria-hidden />
                      {loadByDate[day.date]!.warning}
                    </p>
                  )}
                  {day.places.map((place, index) => {
                    const isLast = index === day.places.length - 1;
                    if (place.slotType) {
                      const firstNormalIdx = day.places.findIndex((p) => !p.slotType);
                      const isBeforeSlot = firstNormalIdx === -1 || index < firstNormalIdx;
                      return (
                        <SlotItem
                          key={`${place.place_id}-${place.slotType}-${index}`}
                          place={place}
                          isLast={isLast}
                          color={dayColor}
                          date={day.date}
                          dayIndex={dayIndex}
                          totalDays={dayPlans.length}
                          isBeforeSlot={isBeforeSlot}
                          onEditSlot={(date, slotType, isBeforeSlot) => setSlotEdit({ date, slotType, isBeforeSlot })}
                        />
                      );
                    }
                    const num = normalIdx++;
                    return (
                      <PlaceItem
                        key={placeKey(place)}
                        place={place}
                        index={num}
                        isLast={isLast}
                        color={dayColor}
                        onRemove={() => removePlaceFromDayPlan(day.date, placeKey(place))}
                        onMemoChange={(memo) => updatePlaceMemo(day.date, placeKey(place), memo)}
                        setDetailPlace={setDetailPlace}
                        nextPlace={day.places[index + 1]}
                      />
                    );
                  })}
                </div>
              );
            })
          : (
            // key={selectedDate} — 날짜 전환 시 DnD 트리를 통째로 재마운트한다.
            // 같은 역(동일 place_id)이 여러 날 하차역으로 들어가면 dnd-kit이 이전 날짜의
            // 동일 ID 노드를 정리 못 해 다른 날 항목이 현재 탭 상단에 잔존하는 문제 방지
            <DndContext key={selectedDate} sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext
                items={normalPlaces.map(placeKey)}
                strategy={verticalListSortingStrategy}
              >
                {/* 슬롯(공항·호텔) 중 일반 장소 앞에 위치한 것들 */}
                {currentPlaces
                  .filter((p) => p.slotType && currentPlaces.findIndex((x) => !x.slotType) > currentPlaces.indexOf(p))
                  .map((place, index) => {
                    const currentDayIndex = dayPlans.findIndex((d) => d.date === selectedDate);
                    return (
                      <SlotItem
                        key={`${place.place_id}-${place.slotType}-before-${index}`}
                        place={place}
                        isLast={false}
                        color={currentDayColor}
                        date={selectedDate}
                        dayIndex={currentDayIndex}
                        totalDays={dayPlans.length}
                        isBeforeSlot={true}
                        onEditSlot={(date, slotType, isBeforeSlot) => setSlotEdit({ date, slotType, isBeforeSlot })}
                      />
                    );
                  })}

                {/* 일반 장소 — 교통은 순서 고정, 나머지는 카테고리가 있으면 섹션별 그룹핑 */}
                {(() => {
                  const hasCat = normalPlaces.some((p) => p.category && p.category !== '교통');
                  if (!hasCat) {
                    return normalPlaces.map((place, normalIndex) => {
                      const globalIndex = currentPlaces.indexOf(place);
                      const isLast = globalIndex === currentPlaces.length - 1;
                      return (
                        <SortablePlaceItem
                          key={placeKey(place)}
                          place={place}
                          index={normalIndex}
                          isLast={isLast}
                          color={currentDayColor}
                          onRemove={() => removePlaceFromDayPlan(selectedDate, placeKey(place))}
                          onMemoChange={(memo) => updatePlaceMemo(selectedDate, placeKey(place), memo)}
                          setDetailPlace={setDetailPlace}
                          isNew={placeKey(place) === newPlaceId}
                          nextPlace={currentPlaces[globalIndex + 1]}
                        />
                      );
                    });
                  }

                  // 교통은 그룹핑 제외 — 원래 순서대로 inline 배치
                  // 나머지는 카테고리별 그룹핑 후 교통이 있던 자리에 끼워 넣기
                  const nonTransitPlaces = normalPlaces.filter((p) => p.category !== '교통');
                  const grouped = new Map<string, GooglePlace[]>();
                  for (const place of nonTransitPlaces) {
                    const cat = place.category ?? '기타';
                    if (!grouped.has(cat)) grouped.set(cat, []);
                    grouped.get(cat)!.push(place);
                  }
                  const orderedCats = [
                    ...CATEGORY_ORDER.filter((c) => grouped.has(c)),
                    ...[...grouped.keys()].filter((c) => !CATEGORY_ORDER.includes(c)),
                  ];

                  // 교통 장소를 원래 인덱스 기준으로 앞/중간/뒤에 삽입
                  const transitWithIdx = normalPlaces
                    .map((p, i) => ({ place: p, idx: i }))
                    .filter(({ place }) => place.category === '교통');

                  const groupedSection = orderedCats.map((cat) => {
                    const places = grouped.get(cat)!;
                    return (
                      <div key={cat} className="mb-2">
                        <div className="flex items-center gap-1.5 px-1 py-1.5 mb-1">
                          <CategoryIcon category={cat} size={13} className="text-[#0f172a]/65 dark:text-white/55" />
                          <span className="text-xs font-bold text-[#0f172a]/65 dark:text-white/55">{cat}</span>
                          <span className="text-[10px] text-[#0f172a]/65 dark:text-white/55">· {places.length}곳</span>
                        </div>
                        {places.map((place, normalIndex) => {
                          const isLast = normalIndex === places.length - 1;
                          return (
                            <SortablePlaceItem
                              key={placeKey(place)}
                              place={place}
                              index={normalPlaces.indexOf(place)}
                              isLast={isLast}
                              color={currentDayColor}
                              onRemove={() => removePlaceFromDayPlan(selectedDate, placeKey(place))}
                              onMemoChange={(memo) => updatePlaceMemo(selectedDate, placeKey(place), memo)}
                              setDetailPlace={setDetailPlace}
                              isNew={placeKey(place) === newPlaceId}
                            />
                          );
                        })}
                      </div>
                    );
                  });

                  // 교통이 없으면 그룹핑만 반환
                  if (transitWithIdx.length === 0) return groupedSection;

                  // 교통 장소가 첫 번째 비교통 장소보다 앞이면 맨 앞에, 아니면 맨 뒤에 배치
                  const firstNonTransitIdx = normalPlaces.findIndex((p) => p.category !== '교통');
                  const transitBefore = transitWithIdx.filter(({ idx }) => firstNonTransitIdx === -1 || idx < firstNonTransitIdx);
                  const transitAfter = transitWithIdx.filter(({ idx }) => firstNonTransitIdx !== -1 && idx >= firstNonTransitIdx);

                  const renderTransit = (items: typeof transitWithIdx) =>
                    items.map(({ place }) => (
                      <SortablePlaceItem
                        key={placeKey(place)}
                        place={place}
                        index={normalPlaces.indexOf(place)}
                        isLast={false}
                        color={currentDayColor}
                        onRemove={() => removePlaceFromDayPlan(selectedDate, placeKey(place))}
                        onMemoChange={(memo) => updatePlaceMemo(selectedDate, placeKey(place), memo)}
                        setDetailPlace={setDetailPlace}
                        isNew={placeKey(place) === newPlaceId}
                      />
                    ));

                  return [
                    ...renderTransit(transitBefore),
                    ...groupedSection,
                    ...renderTransit(transitAfter),
                  ];
                })()}

                {/* 슬롯 중 일반 장소 뒤에 위치한 것들 */}
                {currentPlaces
                  .filter((p) => {
                    if (!p.slotType) return false;
                    const lastNormalIdx = currentPlaces.map((x, i) => (!x.slotType ? i : -1)).filter((i) => i !== -1).at(-1) ?? -1;
                    return currentPlaces.indexOf(p) > lastNormalIdx;
                  })
                  .map((place, index) => {
                    const currentDayIndex = dayPlans.findIndex((d) => d.date === selectedDate);
                    const isLast = index === currentPlaces.filter((p) => {
                      const lastNormalIdx = currentPlaces.map((x, i) => (!x.slotType ? i : -1)).filter((i) => i !== -1).at(-1) ?? -1;
                      return p.slotType && currentPlaces.indexOf(p) > lastNormalIdx;
                    }).length - 1;
                    return (
                      <SlotItem
                        key={`${place.place_id}-${place.slotType}-after-${index}`}
                        place={place}
                        isLast={isLast}
                        color={currentDayColor}
                        date={selectedDate}
                        dayIndex={currentDayIndex}
                        totalDays={dayPlans.length}
                        isBeforeSlot={false}
                        onEditSlot={(date, slotType, isBeforeSlot) => setSlotEdit({ date, slotType, isBeforeSlot })}
                      />
                    );
                  })}
              </SortableContext>
            </DndContext>
          )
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
        <ModalOverlay label="날짜별 여행 도시" onEscape={() => setShowCityInput(false)}>
          <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl shadow-2xl w-full max-w-[300px] max-h-[min(480px,100%)] flex flex-col overflow-hidden border border-[#DBEAFE]/60 dark:border-white/8">
            {/* 헤더 */}
            <div className="px-5 pt-5 pb-3">
              <p className="text-sm font-bold text-[#0f172a] dark:text-white">날짜별 여행 도시</p>
              <p className="text-xs text-[#0f172a]/65 dark:text-white/55 mt-0.5">비워두면 AI가 자동으로 도시를 배분해요</p>
            </div>

            {/* 날짜 목록 */}
            <div className="flex-1 overflow-y-auto px-5 space-y-2 pb-3">
              {dayPlans.map((dp, i) => (
                <div key={dp.date} className="flex items-center gap-2">
                  <span className="text-xs text-[#0f172a]/65 dark:text-white/55 w-12 flex-shrink-0">Day {i + 1}</span>
                  <input
                    type="text"
                    value={dayCities[dp.date] ?? ''}
                    onChange={(e) => setDayCities({ ...dayCities, [dp.date]: e.target.value })}
                    placeholder={searchParams || '도시명'}
                    className="flex-1 text-xs px-3 py-2 rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-[#F8FAFF] dark:bg-[#252527] text-[#0f172a] dark:text-white/80 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:border-[#2563EB]/50 dark:focus:border-[#3B82F6]/50 transition-colors"
                  />
                </div>
              ))}
            </div>

            {/* 버튼 */}
            <div className="px-5 pb-5 pt-2 flex gap-2">
              <Button variant="ghost" onClick={() => setShowCityInput(false)} className="flex-1">취소</Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => {
                  setShowCityInput(false);
                  void handleGenerate();
                }}
              >
                <Sparkles size={13} className="mr-1" />
                생성하기
              </Button>
            </div>
          </div>
        </ModalOverlay>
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
          onSaved={() => {
            setShowSaveModal(false);
            fullReset();
            router.push('/mypage');
          }}
        />
      )}

      {/* 초기화 확인 모달 */}
      {showClearConfirm && (
        <ModalOverlay
          label={isAllView ? '전체 일정 초기화 확인' : '이 날의 장소 삭제 확인'}
          onEscape={() => setShowClearConfirm(false)}
        >
          <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl shadow-2xl w-full max-w-[300px] p-5 flex flex-col gap-4">
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-white/90">
                {isAllView ? '전체 일정을 초기화할까요?' : '이 날의 장소를 모두 삭제할까요?'}
              </p>
              <p className="text-xs text-gray-500 dark:text-white/55 mt-1">
                {isAllView ? '모든 날짜의 장소가 삭제됩니다.' : '삭제 후 되돌릴 수 없습니다.'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setShowClearConfirm(false)} className="flex-1">
                취소
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (isAllView) {
                    clearDayPlans();
                  } else {
                    // 슬롯은 유지하고 일반 장소만 삭제
                    reorderDayPlan(selectedDate, currentPlaces.filter((p) => p.slotType));
                  }
                  setShowClearConfirm(false);
                }}
                className="flex-1"
              >
                삭제
              </Button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
};

export default PlanContainer;
