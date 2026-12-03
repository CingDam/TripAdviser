import { GripVertical, MapPin, Star, Footprints, Car, TrainFront, Bus, TramFront, Clock, StickyNote } from 'lucide-react';
import { useContext, useRef, useState, type SyntheticEvent } from 'react';
import { placeKey } from '@/utils/placeKey';
import { HoursWarningContext } from './hoursWarningContext';
import type { LucideIcon } from 'lucide-react';
import usePlanStore, { GooglePlace, TransitMode } from '@/store/usePlanStore';
import { getTag, getPriceLabel } from '@/utils/placeUtils';
import { estimateWalk } from '@/utils/walkEstimate';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// AI가 부여한 이동수단(transitMode) → 배지 아이콘. 전철·기차·버스는 walkEstimate가 못 구분하는 정보다
// tb_day_plan.memo VARCHAR(200) — 서버 DTO 상한과 같다
export const PLACE_MEMO_MAX = 200;

// 장소 메모 인라인 편집 — 카드 전체가 드래그 대상이라, 편집 영역에서 시작한 누름은 드래그로 넘기지 않는다
// 입력창을 벗어나면 자동 저장 — 저장 버튼을 꼭 눌러야 해서 적어 둔 메모를 잃는다는 피드백. Esc·취소만 저장하지 않는다
function MemoEditor({ initial, onSave, onClose }: { initial: string; onSave: (memo: string) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(initial);
  // 한 번만 끝낸다 — Enter로 저장한 뒤 입력창이 사라지며 blur가 또 오는 경우·취소 뒤 blur를 막는다
  const doneRef = useRef(false);
  const save = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (draft.trim() !== initial.trim()) onSave(draft.trim());
    onClose();
  };
  const cancel = () => {
    doneRef.current = true;
    onClose();
  };
  const stop = (e: SyntheticEvent) => e.stopPropagation();
  // 버튼을 누르는 순간 입력창이 blur돼 먼저 저장되지 않게 — 포커스 이동만 막고 클릭은 그대로 처리한다.
  // 터치는 pointerdown 뒤 합성 mousedown 전에 blur가 날 수 있어 둘 다 막는다
  const keepFocus = (e: SyntheticEvent) => e.preventDefault();
  return (
    <div className="mt-1.5" onPointerDown={stop} onMouseDown={stop} onTouchStart={stop} onKeyDown={stop} onClick={stop}>
      <textarea
        autoFocus
        value={draft}
        maxLength={PLACE_MEMO_MAX}
        rows={2}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Escape') cancel();
          // 한글 조합 중 Enter는 확정 keydown이 한 번 더 온다 — 조합이 끝난 Enter만 저장
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            save();
          }
        }}
        placeholder="예약 번호, 꼭 먹을 메뉴, 준비물…"
        aria-label="장소 메모"
        className="w-full resize-none rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-white/5 px-2.5 py-2 text-xs leading-relaxed text-[#0f172a] dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
      />
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[10px] tabular-nums text-gray-500 dark:text-white/55">
          {draft.length}/{PLACE_MEMO_MAX} · 밖을 누르면 저장돼요
        </span>
        <div className="flex gap-1">
          <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={cancel} className="min-h-8 px-2.5 rounded-lg text-[11px] text-gray-500 dark:text-white/55 hover:text-[#0f172a] dark:hover:text-white/80 transition-colors cursor-pointer">
            취소
          </button>
          <button type="button" onPointerDown={keepFocus} onMouseDown={keepFocus} onClick={save} className="min-h-8 px-2.5 rounded-lg text-[11px] font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer">
            완료
          </button>
        </div>
      </div>
    </div>
  );
}

const TRANSIT_ICONS: Record<TransitMode, LucideIcon> = {
  도보: Footprints,
  전철: TramFront,
  기차: TrainFront,
  버스: Bus,
  차량: Car,
};

// 타임라인 장소 카드 — 번호 원 + 세로 연결선 + 썸네일 + 정보
const PlaceItem = ({
  place, index, isLast, color, onRemove, setDetailPlace, isNew, nextPlace, onMemoChange,
}: {
  place: GooglePlace;
  index: number;
  isLast: boolean;
  color: string;
  onRemove: () => void;
  setDetailPlace: (p: GooglePlace) => void;
  isNew?: boolean;
  // 다음 장소 — 둘 사이 이동시간 배지 계산용. 마지막 항목이면 undefined
  nextPlace?: GooglePlace;
  // 메모 저장 — 없으면 메모 버튼을 숨긴다
  onMemoChange?: (memo: string) => void;
}) => {
  const [editingMemo, setEditingMemo] = useState(false);
  const tag = getTag(place.types ?? []);
  // 좌표가 유효한 두 장소 사이만 추정 — 0,0(복원분)이면 null로 배지 생략
  const walk = !isLast && nextPlace ? estimateWalk(place.location, nextPlace.location) : null;
  // 이동수단 — 다음 장소가 가진 transitMode가 '직전(=현재)→다음' 구간 값이다.
  // AI 정렬을 거친 일정에만 있고, 거리 추정(walk)이 못 구분하는 전철·기차·버스를 표시한다
  const nextMode = !isLast && nextPlace?.transitMode ? nextPlace.transitMode : null;
  const TransitIcon = nextMode ? TRANSIT_ICONS[nextMode] : null;
  // 차량 미사용 여행이면 거리 폴백 배지도 '차로 이동' 대신 대중교통으로 안내
  const useCar = usePlanStore((s) => s.tripConfig.useCar);
  // 이 장소의 시간대에 영업하지 않으면 안내 문구 — PlanContainer가 영업시간을 조회해 채운다
  const hoursWarning = useContext(HoursWarningContext)[placeKey(place)];
  return (
    <div className={`flex gap-3 ${isNew ? 'animate-place-card-in' : ''}`}>
      {/* 왼쪽: 드래그 핸들 + 번호 원 + 연결선 */}
      <div className="flex flex-col items-center flex-shrink-0">
        {/* 드래그 핸들 — 시각 표시용. 실제 드래그 리스너는 SortablePlaceItem 래퍼(카드 전체)에 있다 */}
        <div
          className="text-gray-300 dark:text-white/55 hover:text-gray-500 dark:hover:text-white/50 cursor-grab active:cursor-grabbing mb-1 select-none flex items-center"
        >
          <GripVertical size={14} />
        </div>
        <div
          className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 shadow-sm"
          style={{ background: color }}
        >
          {index + 1}
        </div>
        {/* 마지막 항목이 아니면 점선 연결 */}
        {!isLast && (
          <div className="w-0.5 flex-1 min-h-6 my-1" style={{ background: color + '44' }} />
        )}
      </div>

      {/* 오른쪽: 카드 */}
      <div className={`group/item flex-1 min-w-0 ${isLast ? 'pb-2' : 'pb-4'}`}>
        <div
          className="flex gap-2.5 items-start cursor-pointer group"
          onClick={() => setDetailPlace(place)}
        >
          {/* 썸네일 — 카테고리별 Lucide 아이콘 + 색상 배경 */}
          {(() => {
            const thumbTag = getTag(place.types ?? []);
            const ThumbIcon = thumbTag?.Icon ?? MapPin;
            return (
              <div
                className="flex-shrink-0 rounded-xl flex items-center justify-center"
                style={{
                  width: 52,
                  height: 52,
                  background: thumbTag ? thumbTag.color + '18' : '#EFF6FF',
                }}
              >
                <ThumbIcon size={22} strokeWidth={1.8} style={{ color: thumbTag ? thumbTag.color : '#93C5FD' }} />
              </div>
            );
          })()}
          {/* 텍스트 */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <strong className="text-sm font-semibold truncate max-w-[100px] text-gray-900 dark:text-white/90 group-hover:text-gray-500 dark:group-hover:text-[#60A5FA] transition-colors">
                {place.name}
              </strong>
              {place.rating && (
                <span className="flex items-center gap-0.5 text-xs text-amber-400 font-medium">
                  <Star size={10} fill="currentColor" strokeWidth={0} />
                  {place.rating}
                </span>
              )}
              {tag && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full font-bold"
                  style={{ background: tag.color + '22', color: tag.color }}
                >
                  {tag.label}
                </span>
              )}
              {place.timeSlot && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-[#DBEAFE] text-[#2563EB] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA]">
                  {place.timeSlot}
                </span>
              )}
              {(() => {
                const price = getPriceLabel(place.priceLevel);
                return price ? (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-gray-100 dark:bg-white/8 text-gray-500 dark:text-white/55">
                    {price}
                  </span>
                ) : null;
              })()}
            </div>
            <p className="text-xs text-gray-500 dark:text-white/55 mt-0.5 truncate">{place.formatted_address}</p>
            {hoursWarning && (
              <p className="mt-1 flex items-start gap-1 text-[11px] font-medium leading-snug text-amber-700 dark:text-amber-300 break-keep">
                <Clock size={11} className="mt-[2px] shrink-0" aria-hidden />
                {hoursWarning}
              </p>
            )}
          </div>
        </div>

        {/* 메모 — 저장된 메모는 카드 아래에 보이고, 누르면 그 자리에서 고친다 */}
        {place.memo && !editingMemo && (
          <button
            type="button"
            onClick={() => onMemoChange && setEditingMemo(true)}
            title="눌러서 메모 고치기"
            className="mt-1.5 w-full flex items-start gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-400/10 px-2.5 py-1.5 text-left text-xs leading-relaxed text-amber-900 dark:text-amber-100 cursor-pointer"
          >
            <StickyNote size={12} className="mt-[3px] shrink-0" aria-hidden />
            <span className="whitespace-pre-wrap wrap-anywhere select-text">{place.memo}</span>
          </button>
        )}
        {editingMemo && onMemoChange && (
          <MemoEditor initial={place.memo ?? ''} onSave={onMemoChange} onClose={() => setEditingMemo(false)} />
        )}

        {/* 삭제 · 메모 버튼 — 마우스가 있는 기기에선 카드에 올리거나 키보드로 들어왔을 때만 보인다(목록이 버튼으로 시끄럽지 않게).
            터치 기기는 호버가 없어 늘 보인다. 자리는 남겨 둬 나타날 때 목록이 밀리지 않는다 */}
        <div className="mt-1.5 flex gap-1.5 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/item:opacity-100 [@media(hover:hover)]:group-focus-within/item:opacity-100">
          <button
            onClick={onRemove}
            className="text-[11px] px-2 py-0.5 rounded-lg border border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/55 hover:border-red-200 dark:hover:border-red-500/40 hover:text-red-400 transition-colors cursor-pointer"
          >
            삭제
          </button>
          {/* 메모가 있으면 메모 칸을 눌러 고친다 — '메모 수정' 버튼은 따로 두지 않는다 */}
          {onMemoChange && !editingMemo && !place.memo && (
            <button
              type="button"
              onClick={() => setEditingMemo(true)}
              className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border border-gray-200 dark:border-white/10 text-gray-500 dark:text-white/55 hover:border-[#93C5FD] hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition-colors cursor-pointer"
            >
              <StickyNote size={11} aria-hidden />
              메모
            </button>
          )}
        </div>

        {/* 다음 장소까지 이동 배지.
            AI 정렬이 부여한 수단(transitMode)이 있으면 전철·기차·버스까지 표시(추정값),
            없으면 거리 기반 도보/차량 폴백. 거리·시간 숫자는 Haversine 추정(API 호출 없음) */}
        {nextMode && TransitIcon ? (
          <div className="mt-2 flex items-center gap-1 text-[11px] text-gray-500 dark:text-white/55">
            <TransitIcon size={12} />
            <span>
              {nextMode === '도보' && walk
                ? `다음까지 도보 약 ${walk.minutes}분`
                : walk
                  ? `다음까지 ${nextMode} · 약 ${walk.km.toFixed(1)}km`
                  : `다음까지 ${nextMode}`}
            </span>
          </div>
        ) : walk ? (
          <div className="mt-2 flex items-center gap-1 text-[11px] text-gray-500 dark:text-white/55">
            {walk.isDrive ? (useCar ? <Car size={12} /> : <Bus size={12} />) : <Footprints size={12} />}
            <span>
              {walk.isDrive
                ? `다음까지 약 ${walk.km.toFixed(1)}km · ${useCar ? '차로 이동' : '대중교통 이동'}`
                : `다음까지 도보 약 ${walk.minutes}분`}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
};

// 드래그 가능한 PlaceItem 래퍼 — useSortable 훅으로 DnD 바인딩
export const SortablePlaceItem = (props: Parameters<typeof PlaceItem>[0]) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: placeKey(props.place),
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        // 드래그 중인 항목은 반투명 처리
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 10 : 'auto',
      }}
      {...attributes}
      // 카드 전체에 listeners 바인딩 — 모바일은 카드 어디든 길게 눌러 드래그(TouchSensor delay),
      // 데스크톱은 8px 이상 끌어야 활성화돼 짧은 클릭은 그대로 상세 보기로 동작한다
      {...listeners}
      // select-none + touch-callout 비활성: iOS 길게 누르기 시 텍스트 선택·미리보기 메뉴가 드래그를 가로채지 않게
      className="select-none [-webkit-touch-callout:none]"
    >
      <PlaceItem {...props} />
    </div>
  );
};

export default PlaceItem;
