'use client';
import { format, parseISO } from 'date-fns';
import { ko } from 'date-fns/locale';

interface Props {
  dates: string[];
  cityNames: string[];
  // resolveDayCities 결과 — 모든 날짜에 도시가 하나씩 있다
  value: Record<string, string>;
  onPick: (date: string, city: string) => void;
}

// 날짜마다 그날 머무는 도시를 고른다 — 여러 도시를 고른 여행에서만 보인다
export default function DayCityPicker({ dates, cityNames, value, onPick }: Props) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-gray-700 dark:text-white/75">날짜별 도시</p>
      <ul className="rounded-2xl bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE] dark:border-white/10 divide-y divide-gray-100 dark:divide-white/8">
        {dates.map((date, i) => (
          <li key={date} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
            <span className="w-28 flex-shrink-0 text-sm tabular-nums">
              <span className="font-semibold text-gray-900 dark:text-white/90">Day {i + 1}</span>
              <span className="ml-1.5 text-xs text-gray-500 dark:text-white/55">{format(parseISO(date), 'M/d (eee)', { locale: ko })}</span>
            </span>
            <div role="group" aria-label={`Day ${i + 1} 도시`} className="flex flex-wrap gap-1.5">
              {cityNames.map((name) => {
                const active = value[date] === name;
                return (
                  <button
                    key={name}
                    aria-pressed={active}
                    onClick={() => onPick(date, name)}
                    className={`min-h-11 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer
                      ${active
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-white dark:bg-white/5 border-[#DBEAFE] dark:border-white/10 text-gray-700 dark:text-white/75 hover:border-[#2563EB]'
                      }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
