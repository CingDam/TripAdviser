import { canSortDay, sortDay } from '../hooks/useDaySort';

// 챗봇이 버튼으로 제안할 수 있는 화면 동작 목록 — 이미 화면에 있는 기능만 넣는다.
// 새 동작은 여기 한 항목 + ai-server services/tools/propose_app_action.py의 APP_ACTIONS 한 줄이면 된다
// (챗봇 tool을 새로 만들지 않는다 — tool이 늘수록 판단 모델이 헷갈린다)
interface AppActionSpec {
  title: (dayLabel: string) => string;
  description: string;
  confirmLabel: string;
  doneMessage: (dayLabel: string) => string;
  // 지금 실행할 수 있는지 — 아니면 버튼을 막고 이유를 보인다
  canRun: (date: string) => boolean;
  cannotRunReason: string;
  run: (date: string) => Promise<void>;
}

export const APP_ACTIONS: Record<string, AppActionSpec> = {
  sort_day: {
    title: (day) => `${day} 동선 정렬`,
    description: '장소는 그대로 두고 순서·시간대·정류장만 다시 정리해요',
    confirmLabel: '정렬',
    doneMessage: (day) => `${day} 동선을 정리했어요`,
    canRun: canSortDay,
    cannotRunReason: '정렬할 장소가 2곳 이상 있어야 해요',
    run: sortDay,
  },
};
