'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import usePlanStore from '@/store/usePlanStore';
import { clearAllChatSessions } from '@/components/plans/ai-chat/types';

interface Props {
  className?: string;
  onNavigate?: () => void;
  children: React.ReactNode;
}

// 새 일정 만들기 진입점(헤더 '여행 계획'·메인 첫 버튼) — 도시는 일정 화면 첫 단계에서 고른다.
// 다른 화면에서 오면 일정 레이아웃이 나갈 때 이미 비웠으므로 그냥 이동한다.
// 일정 화면 안에서는 같은 페이지라 컴포넌트가 다시 만들어지지 않아 보던 일정이 남는다 —
// 저장 안 한 변경이 있으면 이탈 확인을 띄우고, 없으면 비운 뒤 새로 연다
export default function NewPlanLink({ className, onNavigate, children }: Props) {
  const pathname = usePathname();

  const handleClick = (e: React.MouseEvent) => {
    onNavigate?.();
    if (pathname !== '/plan') return;
    e.preventDefault();
    const { dayPlans, savedDayPlans, setShowExitGuard, fullReset } = usePlanStore.getState();
    if (dayPlans.length > 0 && dayPlans !== savedDayPlans) {
      setShowExitGuard(true);
      return;
    }
    fullReset();
    clearAllChatSessions();
    // 마법사 진행 상태(단계·고른 도시)는 페이지 컴포넌트 안에 있어 스토어만 비워선 처음으로 안 돌아간다
    window.location.assign('/plan');
  };

  return (
    <Link href="/plan" onClick={handleClick} className={className}>
      {children}
    </Link>
  );
}
