"use client"
import { ComponentProps } from 'react'
import { Hourglass } from 'lucide-react'
import usePlanStore from '@/store/usePlanStore'
import SlotItem from './SlotItem'
import PlaceItem from './PlaceItem'
import { placeKey } from '@/utils/placeKey'
import { getDayColor } from '@/constants/dayColors'
import { DayLoad } from '@/utils/dayLoad'

interface AllDaysPlaceListProps {
  loadByDate: Record<string, DayLoad>;
  onEditSlot: ComponentProps<typeof SlotItem>['onEditSlot'];
}

// 전체보기 — 날짜별 묶음으로 나열(드래그 없음)
const AllDaysPlaceList = ({ loadByDate, onEditSlot }: AllDaysPlaceListProps) => {
  const dayPlans               = usePlanStore((s) => s.dayPlans);
  const removePlaceFromDayPlan = usePlanStore((s) => s.removePlaceFromDayPlan);
  const updatePlaceMemo        = usePlanStore((s) => s.updatePlaceMemo);
  const setDetailPlace         = usePlanStore((s) => s.setDetailPlace);

  return (
    <>
      {dayPlans.map((day, dayIndex) => {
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
                onEditSlot={onEditSlot}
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
      })}
    </>
  );
};

export default AllDaysPlaceList;
