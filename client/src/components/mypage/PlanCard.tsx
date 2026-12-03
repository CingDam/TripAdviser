'use client';
import { MapPin, Calendar, Globe, Lock, Trash2, Eye, Pencil } from 'lucide-react';
import Button from '@/components/common/Button';
import { PlanSummary } from '@/types/plan';

interface PlanCardProps {
  plan: PlanSummary;
  isConfirming: boolean;
  isDeleting: boolean;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const placeCount = (plan: PlanSummary) =>
  plan.dayPlans.filter((dp) => dp.placeId !== null).length;

// '2027-01-27' ~ '2027-01-30' → '1.27–1.30' — 정보 칸이 좁아 연도는 빼고(연도가 다르면 시작에만 붙인다) 한 줄에 맞춘다
const formatDateRange = (start: string | null, end: string | null) => {
  if (!start) return '미정';
  const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
  if (!end || start === end) return md(start);
  const from = start.slice(0, 4) === end.slice(0, 4) ? md(start) : `${start.slice(2, 4)}.${md(start)}`;
  return `${from}–${md(end)}`;
};

export default function PlanCard({ plan, isConfirming, isDeleting, onView, onEdit, onDelete }: PlanCardProps) {
  // 세 구역(제목 · 정보 · 버튼)을 위아래로 나눈다 — 좁은 화면에서 제목·정보·버튼이 한 줄에 몰려
  // 제목이 잘리고 정보가 왼쪽에만 쌓이던 문제. 정보는 3칸, 버튼은 같은 폭으로 고르게 나눈다
  return (
    <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl border border-gray-100 dark:border-white/8 shadow-sm flex flex-col transition-surface hover:shadow-md dark:hover:border-white/12">
      <div className="px-5 pt-5 flex items-start gap-2">
        <h3 className="flex-1 min-w-0 text-base font-bold text-gray-900 dark:text-white/90 line-clamp-2 break-keep">
          {plan.planName}
        </h3>
        {/* 공개/비공개 뱃지 */}
        <span
          className={`mt-0.5 flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-bold flex-shrink-0
            ${plan.isPublic
              ? 'bg-[#EFF6FF] dark:bg-[#60A5FA]/10 text-[#2563EB] dark:text-[#60A5FA]'
              : 'bg-gray-100 dark:bg-white/8 text-gray-500 dark:text-white/55'
            }`}
        >
          {plan.isPublic ? <Globe size={10} /> : <Lock size={10} />}
          {plan.isPublic ? '공개' : '비공개'}
        </span>
      </div>

      {/* 정보 3칸 — 기간 · 도시 · 장소 수 */}
      <dl className="mx-5 mt-4 py-2 grid grid-cols-3 text-center border-y border-gray-100 dark:border-white/8 divide-x divide-gray-100 dark:divide-white/8">
        <div className="min-w-0 px-2 py-1">
          <dt className="flex items-center justify-center gap-1 text-[11px] text-gray-500 dark:text-white/55"><Calendar size={11} aria-hidden />기간</dt>
          <dd className="mt-0.5 text-xs font-semibold text-gray-900 dark:text-white/90 tabular-nums">{formatDateRange(plan.startDate, plan.endDate)}</dd>
        </div>
        <div className="min-w-0 px-2 py-1">
          <dt className="flex items-center justify-center gap-1 text-[11px] text-gray-500 dark:text-white/55"><MapPin size={11} aria-hidden />도시</dt>
          <dd className="mt-0.5 text-xs font-semibold text-gray-900 dark:text-white/90 truncate">{plan.city?.cityName ?? '미정'}</dd>
        </div>
        <div className="min-w-0 px-2 py-1">
          <dt className="text-[11px] text-gray-500 dark:text-white/55">장소</dt>
          <dd className="mt-0.5 text-xs font-semibold text-gray-900 dark:text-white/90 tabular-nums">{placeCount(plan)}곳</dd>
        </div>
      </dl>

      {/* 버튼 — 같은 폭 3칸 */}
      <div className="mt-4 px-5 pb-5 grid grid-cols-3 gap-2">
        <Button variant="secondary" size="sm" onClick={onView} className="min-h-11 flex items-center justify-center gap-1">
          <Eye size={13} />
          보기
        </Button>
        {/* 수정 — plan 에디터로 이동, 도시 좌표가 있으면 lat/lng도 전달해 지도 중심 설정 */}
        <Button variant="secondary" size="sm" onClick={onEdit} className="min-h-11 flex items-center justify-center gap-1">
          <Pencil size={13} />
          수정
        </Button>
        {/* 삭제 — 첫 클릭 확인, 재클릭 확정 */}
        <Button
          variant="danger"
          size="sm"
          onClick={onDelete}
          disabled={isDeleting}
          className={`min-h-11 flex items-center justify-center gap-1 ${
            isConfirming
              ? 'border-red-400 dark:border-red-500/60 text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-500/10'
              : ''
          }`}
        >
          {isDeleting ? (
            <div className="w-3 h-3 border-2 border-red-300 border-t-red-500 rounded-full animate-spin" />
          ) : (
            <Trash2 size={13} />
          )}
          {isConfirming ? '확인' : '삭제'}
        </Button>
      </div>
    </div>
  );
}
