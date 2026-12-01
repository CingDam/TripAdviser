'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { prefersReducedMotion } from '@/utils/motion';

// 천천히 흐르는 가로 목록 — 한 장씩 '휙' 넘어가는 자동 슬라이드 대신 일정한 속도로 흐른다.
// - 마우스를 올리거나, 손가락을 대거나, 키보드 포커스가 들어오면 멈춘다
// - 손으로 넘기는 가로 스크롤은 그대로 — 손을 뗀 뒤 RESUME_MS가 지나면 다시 흐른다
// - 끝없이 이어지도록 목록을 한 번 더 붙이고(복사본은 inert), 절반을 지나면 처음으로 되감는다
// - '동작 줄이기' 사용자와 목록이 화면보다 짧을 때는 흐르지 않는다
const SPEED_PX_PER_SEC = 28;
const RESUME_MS = 2500;

export default function AutoRail({ children, label }: { children: ReactNode; label: string }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const firstRef = useRef<HTMLUListElement>(null);
  const pausedRef = useRef(false);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const first = firstRef.current;
    if (!scroller || !first || prefersReducedMotion()) return;

    let raf = 0;
    let last = performance.now();
    // scrollLeft는 정수로 반올림되므로 소수 이동량을 따로 모은다
    let carry = 0;

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      const loopWidth = first.offsetWidth;
      const overflowing = loopWidth > scroller.clientWidth;
      if (!pausedRef.current && overflowing && !document.hidden) {
        carry += (SPEED_PX_PER_SEC * dt) / 1000;
        const step = Math.floor(carry);
        if (step > 0) {
          carry -= step;
          scroller.scrollLeft += step;
          // 복사본이 첫 목록 자리에 왔으면 같은 화면인 처음으로 되감는다
          if (scroller.scrollLeft >= loopWidth) scroller.scrollLeft -= loopWidth;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pause = () => {
    pausedRef.current = true;
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
  };
  // 손으로 넘긴 직후 바로 흐르면 보던 카드가 밀려나므로 잠깐 기다렸다가 다시 흐른다 — 의도된 지연
  const resumeLater = () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => {
      pausedRef.current = false;
    }, RESUME_MS);
  };
  useEffect(() => () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
  }, []);

  return (
    <div
      ref={scrollerRef}
      role="region"
      aria-label={label}
      className="-mx-4 pl-4 flex overflow-x-auto pb-2 [scrollbar-width:thin]"
      onPointerEnter={pause}
      onPointerLeave={resumeLater}
      onTouchStart={pause}
      onTouchEnd={resumeLater}
      onFocus={pause}
      onBlur={resumeLater}
      onWheel={() => {
        pause();
        resumeLater();
      }}
    >
      <ul ref={firstRef} className="flex gap-4 shrink-0 pr-4">
        {children}
      </ul>
      {/* 끝없이 이어 보이게 붙인 복사본 — 화면낭독기·탭 이동에서는 빠진다 */}
      <ul className="flex gap-4 shrink-0 pr-4" aria-hidden inert>
        {children}
      </ul>
    </div>
  );
}
