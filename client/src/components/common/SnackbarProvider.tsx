'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';

type SnackbarType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  message: string;
  type: SnackbarType;
  leaving: boolean; // true이면 slide-out 애니메이션 실행 중
}

interface SnackbarContextValue {
  show: (message: string, type?: SnackbarType) => void;
}

const SnackbarContext = createContext<SnackbarContextValue>({ show: () => {} });

export const useSnackbar = () => useContext(SnackbarContext);

// 타입별 아이콘 / 색상 토큰
const STYLES: Record<SnackbarType, {
  icon: React.ReactNode;
  bar: string;        // 진행 바 색상
  iconBg: string;     // 아이콘 배경
}> = {
  success: {
    icon:   <CheckCircle2 size={18} strokeWidth={2} />,
    bar:    'bg-emerald-500',
    iconBg: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-500/15',
  },
  error: {
    icon:   <XCircle size={18} strokeWidth={2} />,
    bar:    'bg-red-500',
    iconBg: 'text-red-500 bg-red-50 dark:bg-red-500/15',
  },
  warning: {
    icon:   <AlertTriangle size={18} strokeWidth={2} />,
    bar:    'bg-amber-400',
    iconBg: 'text-amber-500 bg-amber-50 dark:bg-amber-500/15',
  },
  info: {
    icon:   <Info size={18} strokeWidth={2} />,
    bar:    'bg-[#2563EB]',
    iconBg: 'text-[#2563EB] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#60A5FA]/15',
  },
};

// 표시 시간 — 실패·주의는 읽고 대응할 시간이 더 필요하다
const DURATION_MS: Record<SnackbarType, number> = {
  success: 3500,
  info: 3500,
  warning: 5000,
  error: 6000,
};
// slide-out 애니메이션 duration — globals.css animate-toast-out과 맞춰야 함
const SLIDE_OUT_DURATION_MS = 200;
// 한 번에 쌓아 두는 최대 개수 — 넘치면 가장 오래된 것부터 내린다
const MAX_VISIBLE = 3;

let _id = 0;

// 개별 토스트 — 스스로 남은 시간을 세고, 마우스를 올리거나 키보드로 들어오면 멈춘다
const Toast = ({ item, onDismiss }: { item: ToastItem; onDismiss: (id: number) => void }) => {
  const s = STYLES[item.type];
  const duration = DURATION_MS[item.type];
  const [paused, setPaused] = useState(false);
  const remaining = useRef(duration);
  const startedAt = useRef(0);

  useEffect(() => {
    if (paused || item.leaving) return;
    startedAt.current = Date.now();
    const timer = setTimeout(() => onDismiss(item.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [paused, item.leaving, item.id, onDismiss]);

  const isUrgent = item.type === 'error' || item.type === 'warning';

  return (
    <div
      role={isUrgent ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`
        relative flex items-center gap-3 w-[calc(100vw-2.5rem)] sm:w-96 md:w-[28rem]
        pl-4 pr-2 py-3
        bg-white dark:bg-[#2c2c2e]
        border border-gray-100 dark:border-white/10
        rounded-2xl shadow-xl shadow-black/10 dark:shadow-black/40
        overflow-hidden
        ${item.leaving ? 'animate-toast-out' : 'animate-toast-in'}
      `}
    >
      <span className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center ${s.iconBg}`}>
        {s.icon}
      </span>

      <p className="flex-1 min-w-0 text-sm font-medium text-gray-800 dark:text-white/85 leading-snug break-keep">
        {item.message}
      </p>

      {/* 닫기 — 글과 겹치지 않게 같은 줄에 두고, 손가락으로도 누르기 쉬운 40px 영역 */}
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label="알림 닫기"
        className="flex-shrink-0 w-10 h-10 -my-1 flex items-center justify-center rounded-xl text-gray-400 dark:text-white/45 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-white/10 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        <X size={16} strokeWidth={2.25} />
      </button>

      {/* 남은 시간 — 멈추면 막대도 멈춘다 */}
      <div
        aria-hidden
        className={`absolute bottom-0 left-0 right-0 h-0.5 ${s.bar} opacity-50 animate-toast-progress`}
        style={{ animationDuration: `${duration}ms`, animationPlayState: paused ? 'paused' : 'running' }}
      />
    </div>
  );
};

export const SnackbarProvider = ({ children }: { children: React.ReactNode }) => {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    // leaving 플래그 → SLIDE_OUT_DURATION_MS 후 실제 제거
    setItems((prev) => prev.map((t) => t.id === id ? { ...t, leaving: true } : t));
    setTimeout(() => {
      setItems((prev) => prev.filter((t) => t.id !== id));
    }, SLIDE_OUT_DURATION_MS);
  }, []);

  const show = useCallback((message: string, type: SnackbarType = 'info') => {
    const id = ++_id;
    setItems((prev) => {
      // 같은 문구가 이미 떠 있으면 또 쌓지 않는다(연속 클릭 등)
      if (prev.some((t) => !t.leaving && t.message === message && t.type === type)) return prev;
      return [...prev, { id, message, type, leaving: false }];
    });
  }, []);

  // 너무 많이 쌓이면 가장 오래된 것부터 내린다
  useEffect(() => {
    const live = items.filter((t) => !t.leaving);
    if (live.length > MAX_VISIBLE) dismiss(live[0].id);
  }, [items, dismiss]);

  // 토스트 items 변경 시에도 동일 참조 유지 — useSnackbar() 구독 컴포넌트의 불필요 리렌더 방지
  const contextValue = useMemo(() => ({ show }), [show]);

  return (
    <SnackbarContext.Provider value={contextValue}>
      {children}

      {/* 하단 중앙 토스트 스택 */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[9999] flex flex-col-reverse gap-2.5 items-center pointer-events-none">
        {items.map((item) => (
          <div key={item.id} className="pointer-events-auto">
            <Toast item={item} onDismiss={dismiss} />
          </div>
        ))}
      </div>
    </SnackbarContext.Provider>
  );
};
