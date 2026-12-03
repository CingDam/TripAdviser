import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { NOTICES } from '@/lib/notices';

// 메인에 최신 공지를 보이는 기간 — 지나면 줄을 숨긴다(오래된 소식이 첫 화면 아래에 계속 남지 않게)
const FRESH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// 메인 맨 위 '새 소식' 한 줄 — 공지사항에 따로 들어가지 않아도 업데이트를 알 수 있게.
// 최근 공지가 없으면 렌더하지 않는다(빈 섹션 숨김)
export default function LatestUpdate() {
  const latest = NOTICES[0];
  if (!latest) return null;
  const ageMs = Date.now() - new Date(`${latest.date}T00:00:00`).getTime();
  if (ageMs > FRESH_DAYS * DAY_MS) return null;

  const [, month, day] = latest.date.split('-').map(Number);

  return (
    <section aria-label="새 소식" className="bg-[#EFF6FF]/60 dark:bg-[#252527] border-b border-[#DBEAFE] dark:border-white/8">
      <div className="max-w-7xl mx-auto px-4">
        <Link href="/notice" className="group flex items-center gap-3 min-h-14 py-3">
          <span className="shrink-0 text-xs font-bold text-[#2563EB] dark:text-[#60A5FA]">새 소식</span>
          <span className="shrink-0 text-xs text-[#0f172a]/65 dark:text-white/55 tabular-nums">{month}월 {day}일</span>
          <span className="flex-1 min-w-0 truncate text-sm">
            <span className="font-semibold text-[#0f172a] dark:text-white/90 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors">
              {latest.title}
            </span>
            {/* 좁은 화면은 제목만 — 요약까지 넣으면 제목이 잘린다 */}
            <span className="hidden md:inline text-[#0f172a]/65 dark:text-white/55"> · {latest.summary}</span>
          </span>
          <ChevronRight size={16} className="shrink-0 text-[#0f172a]/65 dark:text-white/55 group-hover:text-[#2563EB] dark:group-hover:text-[#60A5FA] transition-colors" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
