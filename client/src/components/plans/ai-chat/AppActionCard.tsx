'use client';
import { useState } from 'react';
import { ListOrdered, Loader2 } from 'lucide-react';
import usePlanStore from '@/store/usePlanStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import Button from '@/components/common/Button';
import { APP_ACTIONS } from './appActions';
import type { AppAction } from './types';

// 챗봇이 제안한 화면 동작 확인 카드 — [정렬] 등을 누르면 일정 패널 버튼과 같은 기능을 실행한다
export default function AppActionCard({ action, disabled, onDone }: {
  action: AppAction;
  disabled: boolean;
  onDone: () => void;
}) {
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const setAiBusy = usePlanStore((s) => s.setAiBusy);
  const setSelectedDate = usePlanStore((s) => s.setSelectedDate);
  const { show } = useSnackbar();
  const [running, setRunning] = useState(false);

  const spec = APP_ACTIONS[action.type];
  const dayIndex = dayPlans.findIndex((d) => d.date === action.date);
  // 모르는 동작(서버가 먼저 배포된 경우)이나 일정에 없는 날짜는 카드를 그리지 않는다 — 누를 수 없는 버튼을 보이지 않게
  if (!spec || dayIndex < 0) return null;
  const dayLabel = `Day ${dayIndex + 1}`;
  const runnable = spec.canRun(action.date);

  const handleConfirm = async () => {
    setRunning(true);
    setAiBusy(true);
    try {
      await spec.run(action.date);
      setSelectedDate(action.date); // 바뀐 날을 바로 보여준다
      show(spec.doneMessage(dayLabel), 'success');
      onDone();
    } catch {
      show('지금은 실행하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setRunning(false);
      setAiBusy(false);
    }
  };

  return (
    <div className="w-full rounded-xl border border-[#DBEAFE] dark:border-white/8 bg-[#EFF6FF]/60 dark:bg-[#252527] p-3.5 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <ListOrdered size={15} className="text-[#2563EB] dark:text-[#60A5FA]" />
        <span className="text-[13px] font-semibold text-[#0f172a] dark:text-white/90 tracking-tight">{spec.title(dayLabel)}</span>
      </div>
      <span className="text-[12px] text-[#0f172a]/65 dark:text-white/55">
        {runnable ? spec.description : spec.cannotRunReason}
      </span>
      <div className="flex gap-2">
        <Button
          onClick={() => void handleConfirm()}
          disabled={disabled || running || !runnable}
          className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5"
        >
          {running && <Loader2 size={14} className="animate-spin" />}
          {spec.confirmLabel}
        </Button>
        <Button variant="ghost" onClick={onDone} disabled={running} className="min-h-11">
          취소
        </Button>
      </div>
    </div>
  );
}
