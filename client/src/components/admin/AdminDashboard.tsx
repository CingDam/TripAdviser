'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, FileText, Flag, Map, Users } from 'lucide-react';
import { nestApi } from '@/config/api.config';

interface AdminStats {
  totalUsers: number;
  totalPlans: number;
  totalPosts: number;
  newUsersThisWeek: number;
  signupTrend: { date: string; count: number }[];
  topCities: { cityName: string; planCount: number }[];
}

interface AdminLogItem {
  logNum: number;
  admin: { name: string } | null;
  action: string;
  reason: string | null;
  createdAt: string;
}

const RECENT_LOG_LIMIT = 8;
// 막대 최대 높이(px) — 값이 0인 날도 축이 보이도록 최소 2px를 남긴다
const BAR_MAX_HEIGHT = 88;
const BAR_MIN_HEIGHT = 2;

// 운영 화면 카드 — 마케팅 페이지(rounded-3xl)보다 곡률을 낮춰 밀도를 높인다
const CARD =
  'rounded-xl border border-[#DBEAFE]/60 bg-white dark:border-white/8 dark:bg-[#2c2c2e]';

const StatCard = ({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | null;
  sub?: string;
}) => (
  <div className={`${CARD} p-4`}>
    <div className="flex items-center gap-1.5 text-[#0f172a]/45 dark:text-white/30">
      {icon}
      <p className="text-xs font-semibold">{label}</p>
    </div>
    <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#0f172a] dark:text-white/90">
      {value?.toLocaleString('ko-KR') ?? '—'}
    </p>
    {sub && <p className="mt-0.5 text-xs text-[#0f172a]/40 dark:text-white/25">{sub}</p>}
  </div>
);

export default function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);

  useEffect(() => {
    void nestApi
      .get<AdminStats>('/admin/stats')
      .then((res) => setStats(res.data))
      .catch(() => setStats(null));

    // 미처리 건수만 필요하므로 limit=1로 total만 받는다
    void nestApi
      .get<{ total: number }>('/admin/reports?page=1&limit=1')
      .then((res) => setPendingCount(res.data.total))
      .catch(() => setPendingCount(null));

    void nestApi
      .get<{ data: AdminLogItem[] }>(`/admin/logs?page=1&limit=${RECENT_LOG_LIMIT}`)
      .then((res) => setLogs(res.data.data))
      .catch(() => setLogs([]));
  }, []);

  const maxSignup = Math.max(1, ...(stats?.signupTrend.map((d) => d.count) ?? [1]));

  return (
    <div>
      <h1 className="mb-5 text-xl font-bold tracking-tight text-[#0f172a] dark:text-white/90">
        대시보드
      </h1>

      {/* 주요 지표 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={<Users size={14} />}
          label="회원"
          value={stats?.totalUsers ?? null}
          sub={stats ? `이번 주 +${stats.newUsersThisWeek.toLocaleString('ko-KR')}` : undefined}
        />
        <StatCard icon={<Map size={14} />} label="일정" value={stats?.totalPlans ?? null} />
        <StatCard icon={<FileText size={14} />} label="게시글" value={stats?.totalPosts ?? null} />
        <Link
          href="/admin/reports"
          className={`${CARD} p-4 transition-colors duration-200 hover:border-[#2563EB]/40 focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:hover:border-[#60A5FA]/40`}
        >
          <div className="flex items-center gap-1.5 text-[#0f172a]/45 dark:text-white/30">
            <Flag size={14} />
            <p className="text-xs font-semibold">미처리 신고</p>
          </div>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#0f172a] dark:text-white/90">
            {pendingCount?.toLocaleString('ko-KR') ?? '—'}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#2563EB] dark:text-[#60A5FA]">
            처리하러 가기
            <ArrowRight size={11} />
          </p>
        </Link>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {/* 가입 추이 — 최근 30일 */}
        <section className={`${CARD} p-5 lg:col-span-2`}>
          <div className="mb-5 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#0f172a] dark:text-white/90">가입 추이</h2>
            <span className="text-xs text-[#0f172a]/40 dark:text-white/25">최근 30일</span>
          </div>
          {!stats ? (
            <div
              className="animate-pulse rounded-lg bg-gray-200 dark:bg-white/10"
              style={{ height: BAR_MAX_HEIGHT }}
            />
          ) : (
            <div className="flex items-end gap-[3px]" style={{ height: BAR_MAX_HEIGHT }}>
              {stats.signupTrend.map((d) => (
                <div
                  key={d.date}
                  className="group relative flex h-full flex-1 items-end justify-center"
                >
                  <div
                    className="w-full rounded-sm bg-[#2563EB]/60 transition-colors duration-200 group-hover:bg-[#2563EB] dark:bg-[#3B82F6]/60 dark:group-hover:bg-[#3B82F6]"
                    style={{
                      height: Math.max(BAR_MIN_HEIGHT, (d.count / maxSignup) * BAR_MAX_HEIGHT),
                    }}
                  />
                  {/* 색상만으로 값을 전달하지 않도록 호버 시 숫자를 함께 노출 */}
                  <span className="pointer-events-none absolute -top-7 hidden whitespace-nowrap rounded-lg bg-[#0f172a] px-2 py-1 text-[10px] text-white group-hover:block dark:bg-white dark:text-[#0f172a]">
                    {d.date.slice(5)} · {d.count}명
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 인기 도시 */}
        <section className={`${CARD} p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-[#0f172a] dark:text-white/90">인기 도시</h2>
          {!stats || stats.topCities.length === 0 ? (
            <p className="text-sm text-[#0f172a]/40 dark:text-white/25">데이터가 없습니다.</p>
          ) : (
            <ul className="space-y-2.5">
              {stats.topCities.map((c, i) => (
                <li key={c.cityName} className="flex items-center gap-3 text-sm">
                  <span className="w-4 font-bold text-[#2563EB] dark:text-[#60A5FA]">{i + 1}</span>
                  <span className="flex-1 truncate text-[#0f172a] dark:text-white/90">
                    {c.cityName}
                  </span>
                  <span className="font-semibold tabular-nums text-[#0f172a]/45 dark:text-white/30">
                    {c.planCount.toLocaleString('ko-KR')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 최근 처리 내역 */}
      <section className={`${CARD} mt-4 p-5`}>
        <h2 className="mb-2 text-sm font-semibold text-[#0f172a] dark:text-white/90">
          최근 처리 내역
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-[#0f172a]/40 dark:text-white/25">아직 기록이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-[#DBEAFE]/50 dark:divide-white/8">
            {logs.map((log) => (
              <li key={log.logNum} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5">
                <span className="text-sm font-semibold text-[#0f172a] dark:text-white/90">
                  {log.admin?.name ?? '(삭제된 계정)'}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-[#0f172a]/50 dark:text-white/30">
                  {log.action}
                </span>
                <span className="text-xs tabular-nums text-[#0f172a]/35 dark:text-white/25">
                  {new Date(log.createdAt).toLocaleString('ko-KR')}
                </span>
                {log.reason && (
                  <span className="w-full text-xs text-[#0f172a]/40 dark:text-white/25">
                    {log.reason}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
