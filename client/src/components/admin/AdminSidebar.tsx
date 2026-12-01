'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Flag, ImageIcon, LayoutDashboard, Users } from 'lucide-react';
import { nestApi } from '@/config/api.config';

const NAV = [
  { href: '/admin', label: '대시보드', icon: LayoutDashboard },
  { href: '/admin/users', label: '회원 관리', icon: Users },
  { href: '/admin/reports', label: '신고 처리', icon: Flag },
  { href: '/admin/cities', label: '도시 사진', icon: ImageIcon },
] as const;

export default function AdminSidebar() {
  const pathname = usePathname();
  const [pending, setPending] = useState<number | null>(null);

  useEffect(() => {
    // 미처리 건수만 필요하므로 limit=1로 total만 받는다
    void nestApi
      .get<{ total: number }>('/admin/reports?page=1&limit=1')
      .then((res) => setPending(res.data.total))
      .catch(() => setPending(null));
    // pathname이 바뀔 때마다 다시 센다 — 신고를 처리하고 다른 탭으로 이동하면 배지가 갱신돼야 한다
  }, [pathname]);

  return (
    <nav
      aria-label="관리자 메뉴"
      className="flex gap-1 overflow-x-auto border-b border-[#DBEAFE]/60 px-1 pb-px md:sticky md:top-6 md:h-fit md:w-52 md:flex-col md:overflow-visible md:border-b-0 md:px-0 md:pb-0 dark:border-white/8"
    >
      {NAV.map(({ href, label, icon: Icon }) => {
        // /admin은 하위 경로의 접두사이므로 완전 일치로만 판정한다
        const active = href === '/admin' ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              active
                ? 'bg-[#EFF6FF] text-[#2563EB] dark:bg-white/8 dark:text-[#60A5FA]'
                : 'text-[#0f172a]/65 hover:bg-[#EFF6FF]/60 hover:text-[#0f172a] dark:text-white/55 dark:hover:bg-white/5 dark:hover:text-white/80'
            }`}
          >
            <Icon size={16} />
            {label}
            {href === '/admin/reports' && pending !== null && pending > 0 && (
              <span className="ml-auto rounded-md bg-red-500/10 px-1.5 py-0.5 text-[11px] font-bold text-red-500 dark:bg-red-500/15 dark:text-red-400">
                {pending}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
