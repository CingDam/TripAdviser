'use client';
import { useEffect, useRef, useState } from 'react';
import { MessagesSquare, Plus, Trash2 } from 'lucide-react';
import type { ConversationSummary } from './hooks/useConversations';

const TIME_FORMAT: Intl.DateTimeFormatOptions = { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' };

// 이 일정의 지난 대화 목록 — 골라서 이어 하거나 지운다. 로그인한 저장된 일정에서만 보인다
export default function ConversationMenu({ list, activeId, disabled, onOpen, onNew, onRemove }: {
  list: ConversationSummary[];
  activeId: string | null;
  disabled: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
  onRemove: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // 바깥을 누르거나 Esc면 닫는다
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    // 기준점을 두지 않는다 — 목록이 버튼이 아니라 챗봇 패널(relative) 폭에 맞춰 펼쳐진다.
    // 버튼에 붙이면 좁은 좌측 패널(약 280px)에서 목록이 왼쪽으로 잘린다
    <div ref={rootRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        disabled={disabled}
        aria-expanded={open}
        aria-label="대화 목록"
        title="대화 목록"
        className="w-8 h-8 rounded-lg hover:bg-[#EFF6FF] dark:hover:bg-white/[0.06] flex items-center justify-center transition-colors cursor-pointer text-[#0f172a]/65 hover:text-[#2563EB] dark:text-white/55 dark:hover:text-white/90 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <MessagesSquare size={15} strokeWidth={2} />
      </button>

      {open && (
        <div className="absolute left-3 right-3 top-14 z-30 max-h-80 overflow-y-auto rounded-2xl border border-[#DBEAFE] dark:border-white/8 bg-white dark:bg-[#2c2c2e] shadow-xl p-1.5">
          <button
            onClick={pick(onNew)}
            className="w-full min-h-11 flex items-center gap-2 px-3 rounded-xl text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <Plus size={15} /> 새 대화
          </button>
          {list.length === 0 ? (
            <p className="px-3 py-3 text-xs text-[#0f172a]/65 dark:text-white/55">아직 저장된 대화가 없어요</p>
          ) : (
            <ul aria-label="지난 대화" className="mt-1 flex flex-col">
              {list.map((c) => (
                <li key={c.id} className="group flex items-center">
                  <button
                    onClick={pick(() => onOpen(c.id))}
                    aria-current={c.id === activeId ? 'true' : undefined}
                    className={`flex-1 min-w-0 min-h-11 px-3 py-1.5 rounded-xl text-left transition-colors cursor-pointer hover:bg-[#EFF6FF] dark:hover:bg-white/8 ${c.id === activeId ? 'bg-[#EFF6FF] dark:bg-white/8' : ''}`}
                  >
                    <span className="block text-sm text-[#0f172a] dark:text-white/90 truncate">{c.title}</span>
                    {c.updatedAt && (
                      <span className="block text-[11px] text-[#0f172a]/65 dark:text-white/55 tabular-nums">
                        {new Date(c.updatedAt).toLocaleString('ko-KR', TIME_FORMAT)}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => onRemove(c.id)}
                    aria-label={`'${c.title}' 대화 지우기`}
                    className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-[#0f172a]/65 dark:text-white/55 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
