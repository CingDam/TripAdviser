'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface Step {
  icon: ReactNode;
  title: string;
  body: string;
  fragment: ReactNode;
}

// 넓은 화면 전용 — 왼쪽 설명을 스크롤하면 오른쪽에 고정된 일정 화면이 단계에 맞춰 바뀐다.
// 글은 처음부터 모두 보이고(스크롤해야 나타나는 효과 아님), 오른쪽 화면만 지금 읽는 단계를 따라간다.
// 동작 줄이기에서는 화면 전환의 흐려짐 효과만 꺼진다(motion-reduce)
export default function HowItWorksScroll({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    // 화면 세로 가운데 띠에 들어온 단계를 '지금 단계'로 본다
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    stepRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-16">
      {/* 왼쪽: 단계 설명 — 각 단계가 화면 높이의 절반 이상을 차지해 스크롤로 넘어간다 */}
      <ol>
        {steps.map((s, i) => (
          <li
            key={s.title}
            ref={(el) => {
              stepRefs.current[i] = el;
            }}
            data-step={i}
            aria-current={active === i ? 'step' : undefined}
            className="min-h-[55vh] flex flex-col justify-center first:pt-0"
          >
            <p className={`text-sm font-bold tabular-nums transition-colors motion-reduce:transition-none ${active === i ? 'text-[#2563EB] dark:text-[#60A5FA]' : 'text-[#0f172a]/65 dark:text-white/55'}`}>
              0{i + 1}
            </p>
            <h3 className={`mt-3 flex items-center gap-3 text-3xl font-extrabold tracking-tight transition-colors motion-reduce:transition-none ${active === i ? 'text-[#0f172a] dark:text-white' : 'text-[#0f172a]/65 dark:text-white/55'}`}>
              {s.title}
            </h3>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-[#0f172a]/65 dark:text-white/60 break-keep">{s.body}</p>
          </li>
        ))}
      </ol>

      {/* 오른쪽: 고정된 일정 화면 — 단계별 화면을 겹쳐 두고 지금 단계만 보인다 */}
      <div className="relative">
        <div className="sticky top-[calc(50vh-240px)]">
          <div className="rounded-3xl bg-white dark:bg-[#2c2c2e] shadow-xl shadow-[#2563EB]/[0.06] dark:shadow-black/30 overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[#DBEAFE]/60 dark:border-white/8">
              <p className="text-sm font-bold text-[#0f172a] dark:text-white">시즈오카 2박 3일</p>
              <div className="flex gap-1 text-xs font-semibold">
                <span className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white">Day 1</span>
                <span className="px-2.5 py-1 rounded-lg text-[#0f172a]/55 dark:text-white/50">Day 2</span>
              </div>
            </div>
            <div className="relative h-[400px]">
              {steps.map((s, i) => (
                <div
                  key={s.title}
                  aria-hidden={active !== i}
                  className={`absolute inset-0 p-6 transition-opacity duration-300 motion-reduce:transition-none ${active === i ? 'opacity-100' : 'opacity-0'}`}
                >
                  {/* 카드용 조각을 그대로 쓰되 큰 화면에 맞춰 키운다 */}
                  <div className="mx-auto max-w-sm [zoom:1.3]">{s.fragment}</div>
                </div>
              ))}
            </div>
          </div>
          {/* 진행 표시 */}
          <div className="mt-5 flex justify-center gap-2" aria-hidden>
            {steps.map((s, i) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none ${active === i ? 'w-8 bg-[#2563EB]' : 'w-1.5 bg-[#0f172a]/20 dark:bg-white/20'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
