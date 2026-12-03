"use client"
import { ChevronLeft } from 'lucide-react'
import usePlanStore from '@/store/usePlanStore'
import { getDayColor } from '@/constants/dayColors'

interface PlanDayTabsProps {
  onCollapse: (v: boolean) => void;
}

// 일정 패널 상단 Day 탭 — 전체보기·날짜 선택과 데스크톱 접기 버튼.
// 선택 상태는 파란 액센트 하나로 통일하고, 일자 색은 지도 핀과 맞추는 점으로만 쓴다
// (일자 색을 글자 배경으로 쓰면 흰 글자 대비가 모자란다 — ui-ux.md 화면 구성)
const TAB_BASE = 'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium whitespace-nowrap transition-surface cursor-pointer';
const TAB_ACTIVE = 'bg-[#2563EB] text-white shadow-sm';
const TAB_IDLE = 'bg-gray-100 dark:bg-white/8 text-gray-600 dark:text-white/65 hover:bg-gray-200 dark:hover:bg-white/12';

const PlanDayTabs = ({ onCollapse }: PlanDayTabsProps) => {
  const dayPlans        = usePlanStore((s) => s.dayPlans);
  const selectedDate    = usePlanStore((s) => s.selectedDate);
  const setSelectedDate = usePlanStore((s) => s.setSelectedDate);
  const isAllView = selectedDate === 'all';

  return (
    <div className="flex items-center gap-2 px-3 py-2.5 overflow-x-auto border-b border-gray-100 dark:border-white/8 flex-shrink-0">
      <button
        onClick={() => setSelectedDate('all')}
        aria-pressed={isAllView}
        className={`${TAB_BASE} ${isAllView ? TAB_ACTIVE : TAB_IDLE}`}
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
            aria-pressed={isActive}
            className={`${TAB_BASE} ${isActive ? TAB_ACTIVE : TAB_IDLE}`}
          >
            {/* 지도 핀과 같은 일자 색 — 파란 선택 배경 위에서도 보이게 흰 테두리 */}
            <span
              className={`w-2 h-2 rounded-full flex-shrink-0 ${isActive ? 'ring-2 ring-white/90' : ''}`}
              style={{ background: dayColor }}
              aria-hidden
            />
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
  );
};

export default PlanDayTabs;
