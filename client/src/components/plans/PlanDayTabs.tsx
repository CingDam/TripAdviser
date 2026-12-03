"use client"
import { ChevronLeft } from 'lucide-react'
import usePlanStore from '@/store/usePlanStore'
import { getDayColor } from '@/constants/dayColors'

interface PlanDayTabsProps {
  onCollapse: (v: boolean) => void;
}

// 일정 패널 상단 Day 탭 — 전체보기·날짜 선택과 데스크톱 접기 버튼
const PlanDayTabs = ({ onCollapse }: PlanDayTabsProps) => {
  const dayPlans        = usePlanStore((s) => s.dayPlans);
  const selectedDate    = usePlanStore((s) => s.selectedDate);
  const setSelectedDate = usePlanStore((s) => s.setSelectedDate);
  const isAllView = selectedDate === 'all';

  return (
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
  );
};

export default PlanDayTabs;
