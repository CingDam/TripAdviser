"use client"
import { ComponentProps } from 'react'
import CategoryIcon from './CategoryIcon';
import usePlanStore, { GooglePlace } from '@/store/usePlanStore'
import { arrangeWithSlots } from '@/utils/slotLayout'
import SlotItem from './SlotItem'
import { SortablePlaceItem } from './PlaceItem'
import { placeKey } from '@/utils/placeKey'
import { DAY_COLORS, getDayColor } from '@/constants/dayColors'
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

interface DayPlaceListProps {
  currentPlaces: GooglePlace[];
  normalPlaces: GooglePlace[];
  newPlaceId: string | null;
  onEditSlot: ComponentProps<typeof SlotItem>['onEditSlot'];
}

// 선택한 하루의 장소 목록 — 일반 장소는 드래그로 순서 변경, 슬롯(공항·호텔)은 앞뒤 고정
const DayPlaceList = ({ currentPlaces, normalPlaces, newPlaceId, onEditSlot }: DayPlaceListProps) => {
  const dayPlans               = usePlanStore((s) => s.dayPlans);
  const selectedDate           = usePlanStore((s) => s.selectedDate);
  const removePlaceFromDayPlan = usePlanStore((s) => s.removePlaceFromDayPlan);
  const updatePlaceMemo        = usePlanStore((s) => s.updatePlaceMemo);
  const reorderDayPlan         = usePlanStore((s) => s.reorderDayPlan);
  const setDetailPlace         = usePlanStore((s) => s.setDetailPlace);

  // MouseSensor: 데스크톱 — 8px 이동 후 활성화해 클릭(상세 보기)과 구분
  // TouchSensor: 모바일 — 250ms 길게 누르면 활성화. 그냥 쓸어내리면 리스트 스크롤로 동작한다
  //   (PointerSensor는 모바일에서 브라우저가 터치를 스크롤로 가져가 pointercancel로 드래그가 끊김)
  // KeyboardSensor: 키보드 접근성 지원
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // 드래그 종료 — 슬롯이 아닌 일반 장소만 재정렬, 슬롯은 앞뒤 위치 유지
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || selectedDate === 'all') return;
    const oldIndex = normalPlaces.findIndex((p) => placeKey(p) === active.id);
    const newIndex = normalPlaces.findIndex((p) => placeKey(p) === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(normalPlaces, oldIndex, newIndex);

    const dayIndex = dayPlans.findIndex((d) => d.date === selectedDate);
    reorderDayPlan(selectedDate, arrangeWithSlots(currentPlaces, reordered, dayIndex, dayPlans.length));
  };

  const currentDayColor = selectedDate && selectedDate !== 'all' ? getDayColor(selectedDate, dayPlans) : DAY_COLORS[0];

  return (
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
                onEditSlot={onEditSlot}
              />
            );
          })}

        {/* 일반 장소 — 교통은 순서 고정, 나머지는 카테고리가 있으면 섹션별 그룹핑 */}
        {(() => {
          const hasCat = normalPlaces.some((p) => p.category && p.category !== '교통');
          // 시간대가 붙었으면 정렬이 끝난 날 — 번호가 동선 순서라 카테고리로 묶으면 1·4·2·11처럼 뒤섞인다.
          // 자동생성도 정렬까지 마치므로, 묶음은 정렬 전 목록에서만 쓴다
          const isRouteOrdered = normalPlaces.some((p) => p.timeSlot);
          if (!hasCat || isRouteOrdered) {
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
                onEditSlot={onEditSlot}
              />
            );
          })}
      </SortableContext>
    </DndContext>
  );
};

export default DayPlaceList;
