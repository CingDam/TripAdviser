'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/common/Header';
import usePlanStore from '@/store/usePlanStore';
import { clearAllChatSessions } from '@/components/plans/ai-chat/types';

// 일정 편집 중 이탈 확인 모달
const ExitConfirmModal = ({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) => (
  <div className="fixed inset-0 z-[100] flex items-center justify-center">
    <div
      className="absolute inset-0 bg-black/40 backdrop-blur-sm"
      onClick={onCancel}
    />
    <div className="relative z-10 bg-white dark:bg-[#2c2c2e] rounded-3xl p-8 shadow-2xl border border-gray-100 dark:border-white/8 max-w-sm w-full mx-4">
      <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
        저장하지 않고 나가시겠습니까?
      </h2>
      <p className="text-sm text-gray-500 dark:text-white/55 mb-6">
        지금까지 추가한 장소가 모두 초기화됩니다.
      </p>
      <div className="flex gap-2">
        <button
          onClick={onCancel}
          className="flex-1 py-2.5 rounded-xl text-sm font-medium border border-gray-200 dark:border-white/10 text-gray-600 dark:text-white/60 hover:bg-gray-50 dark:hover:bg-white/5 transition-all cursor-pointer"
        >
          계속 편집
        </button>
        <button
          onClick={onConfirm}
          className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-red-500 hover:bg-red-600 text-white transition-all cursor-pointer"
        >
          나가기
        </button>
      </div>
    </div>
  </div>
);

export default function PlanLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const showExitGuard = usePlanStore((s) => s.showExitGuard);
  const setShowExitGuard = usePlanStore((s) => s.setShowExitGuard);
  const fullReset = usePlanStore((s) => s.fullReset);

  // ref로 최신 dayPlans 값 참조 — popstate 핸들러 클로저 재생성 없이 최신 상태 조회
  // 날짜만 설정된 경우도 포함 — 플랜 페이지를 떠날 때 항상 초기화 확인
  const hasPlanDataRef = useRef(false);
  hasPlanDataRef.current = dayPlans.length > 0;

  // 레이아웃 언마운트 시 항상 fullReset — 이탈 경로(로고·뒤로가기·가드 확인)와 무관하게 상태 정리
  // 챗봇 대화도 함께 정리 — sessionStorage는 탭이 살아있는 한 유지돼 재진입 시 이전 대화가 복원되던 문제
  useEffect(() => {
    return () => {
      fullReset();
      clearAllChatSessions();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 브라우저 뒤로가기 인터셉트
  // 더미 history 엔트리를 추가해두고 popstate 발생 시 장소가 있으면 모달 표시
  useEffect(() => {
    window.history.pushState({ planGuard: true }, '');

    const handlePopState = () => {
      if (hasPlanDataRef.current) {
        // 장소가 있으면 더미 엔트리 재추가하고 모달 표시
        window.history.pushState({ planGuard: true }, '');
        setShowExitGuard(true);
      } else {
        // 장소 없으면 바로 메인으로 이동
        fullReset();
        router.push('/');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmExit = () => {
    fullReset();
    router.push('/');
  };

  const handleCancelExit = () => {
    setShowExitGuard(false);
  };

  return (
    // h-dvh — 모바일 브라우저에서 100vh(h-screen)는 주소창·하단 툴바까지 포함한 높이라
    // 실제 보이는 영역보다 길어 하단 탭바가 화면 밖으로 밀렸다(검색 후 키보드가 닫히며 특히 두드러짐).
    // dvh는 툴바를 뺀 실제 보이는 높이. overflow-hidden으로 바깥 문서 스크롤 자체를 막는다
    <div className="flex flex-col h-dvh overflow-hidden">
      <Header />
      <main className="flex-1 overflow-hidden">
        {children}
      </main>
      {showExitGuard && (
        <ExitConfirmModal onConfirm={handleConfirmExit} onCancel={handleCancelExit} />
      )}
    </div>
  );
}
