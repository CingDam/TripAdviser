'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { prefersReducedMotion } from '@/utils/motion';

// 한 장씩 넘어가는 가로 목록 — 손으로 스와이프하듯 INTERVAL_MS마다 카드 한 장만큼 넘기고, 끝에 닿으면 처음으로 돌아간다.
// - 마우스를 올리거나, 손가락을 대거나, 키보드 포커스가 들어오면 그동안 멈춘다
// - 손으로 넘기기·이전/다음 버튼은 그대로, 카드는 scroll-snap으로 한 장 단위로 멈춘다
// - 정지 버튼으로 자동 넘김을 끌 수 있다(움직이는 콘텐츠는 멈출 수단이 있어야 한다 — WCAG 2.2.2)
// - '동작 줄이기' 사용자는 처음부터 꺼져 있고, 넘길 때도 부드러운 스크롤 없이 바로 이동한다
const INTERVAL_MS = 3500;
// 카드 사이 간격(gap-4) — 한 장 너비 계산에 더한다
const GAP_PX = 16;
// 스크롤 끝 판정 여유 — 소수점 픽셀 때문에 정확히 같지 않을 수 있다
const EDGE_PX = 4;

export default function AutoRail({ children, label }: { children: ReactNode; label: string }) {
  const scrollerRef = useRef<HTMLUListElement>(null);
  const holdRef = useRef(false);
  // 사용자가 정지 버튼을 눌렀는지 — 호버 정지와 달리 다시 누를 때까지 유지
  const [stopped, setStopped] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => setReduced(prefersReducedMotion()), []);

  const step = (dir: 1 | -1) => {
    const el = scrollerRef.current;
    const card = el?.querySelector('li');
    if (!el || !card) return;
    const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - EDGE_PX;
    const atStart = el.scrollLeft <= EDGE_PX;
    if (dir === 1 && atEnd) el.scrollTo({ left: 0, behavior });
    else if (dir === -1 && atStart) el.scrollTo({ left: el.scrollWidth, behavior });
    else el.scrollBy({ left: dir * (card.offsetWidth + GAP_PX), behavior });
  };

  useEffect(() => {
    if (stopped || reduced) return;
    const id = setInterval(() => {
      const el = scrollerRef.current;
      // 호버·터치·포커스 중이거나 탭이 숨겨졌거나 넘길 게 없으면 이번 차례는 건너뛴다
      if (!el || holdRef.current || document.hidden || el.scrollWidth <= el.clientWidth) return;
      step(1);
    }, INTERVAL_MS);
    return () => clearInterval(id);
  }, [stopped, reduced]);

  const hold = () => {
    holdRef.current = true;
  };
  const release = () => {
    holdRef.current = false;
  };

  const btn =
    'w-10 h-10 rounded-full flex items-center justify-center border border-[#0f172a]/15 dark:border-white/15 text-[#0f172a]/70 dark:text-white/70 hover:text-[#2563EB] hover:border-[#2563EB]/40 dark:hover:text-[#93C5FD] transition-colors cursor-pointer';

  return (
    <div>
      <ul
        ref={scrollerRef}
        aria-label={label}
        className="-mx-4 px-4 flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onPointerEnter={hold}
        onPointerLeave={release}
        onTouchStart={hold}
        onTouchEnd={release}
        onFocus={hold}
        onBlur={release}
      >
        {children}
      </ul>

      <div className="mt-5 flex items-center justify-end gap-2">
        {!reduced && (
          <button
            type="button"
            className={btn}
            onClick={() => setStopped((v) => !v)}
            aria-label={stopped ? '자동 넘김 켜기' : '자동 넘김 멈추기'}
          >
            {stopped ? <Play size={15} /> : <Pause size={15} />}
          </button>
        )}
        <button type="button" className={btn} onClick={() => step(-1)} aria-label="이전 도시">
          <ChevronLeft size={18} />
        </button>
        <button type="button" className={btn} onClick={() => step(1)} aria-label="다음 도시">
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
