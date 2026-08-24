'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  FileText,
  Flag,
  Map,
  Users,
} from 'lucide-react';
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

const RECENT_LOG_LIMIT = 5;
// 막대 최대 높이(px) — 값이 0인 날도 축이 보이도록 최소 2px를 남긴다
const BAR_MAX_HEIGHT = 96;
const BAR_MIN_HEIGHT = 2;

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
  <div className="rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-6">
    <div className="flex items-center gap-2 text-[#0f172a]/50 dark:text-white/30">
      {icon}
      <p className="text-sm font-semibold">{label}</p>
    </div>
    <p className="mt-2 text-3xl font-extrabold text-[#0f172a] dark:text-white/90">
      {value?.toLocaleString('ko-KR') ?? '—'}
    </p>
    {sub && (
      <p className="mt-1 text-xs text-[#0f172a]/40 dark:text-white/25">{sub}</p>
    )}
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
      .get<{ data: AdminLogItem[] }>(
        `/admin/logs?page=1&limit=${RECENT_LOG_LIMIT}`,
      )
      .then((res) => setLogs(res.data.data))
      .catch(() => setLogs([]));
  }, []);

  const maxSignup = Math.max(
    1,
    ...(stats?.signupTrend.map((d) => d.count) ?? [1]),
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="mb-8">
        <p className="text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] mb-2 tracking-widest uppercase">
          Admin
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0f172a] dark:text-white/90">
          관리자
        </h1>
      </div>

      {/* 주요 지표 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          icon={<Users size={16} />}
          label="회원"
          value={stats?.totalUsers ?? null}
          sub={
            stats
              ? `이번 주 +${stats.newUsersThisWeek.toLocaleString('ko-KR')}`
              : undefined
          }
        />
        <StatCard
          icon={<Map size={16} />}
          label="일정"
          value={stats?.totalPlans ?? null}
        />
        <StatCard
          icon={<FileText size={16} />}
          label="게시글"
          value={stats?.totalPosts ?? null}
        />
        <Link
          href="/admin/reports"
          className="rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-6 transition-all duration-200 hover:shadow-lg hover:scale-[1.02] focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <div className="flex items-center gap-2 text-[#0f172a]/50 dark:text-white/30">
            <Flag size={16} />
            <p className="text-sm font-semibold">미처리 신고</p>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-[#0f172a] dark:text-white/90">
            {pendingCount?.toLocaleString('ko-KR') ?? '—'}
          </p>
          <p className="mt-1 flex items-center gap-1 text-xs text-[#2563EB] dark:text-[#60A5FA]">
            처리하러 가기
            <ArrowRight size={12} />
          </p>
        </Link>
      </div>

      {/* 가입 추이 — 최근 30일 */}
      <section className="mt-10 rounded-3xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-6">
        <div className="flex items-baseline justify-between mb-6">
          <h2 className="text-base font-semibold text-[#0f172a] dark:text-white/90">
            가입 추이
          </h2>
          <span className="text-xs text-[#0f172a]/40 dark:text-white/25">
            최근 30일
          </span>
        </div>
        {!stats ? (
          <div className="h-28 rounded-xl bg-gray-200 dark:bg-white/10 animate-pulse" />
        ) : (
          <div className="overflow-x-auto">
            <div
              className="flex items-end gap-1 min-w-[480px]"
              style={{ height: BAR_MAX_HEIGHT }}
            >
              {stats.signupTrend.map((d) => (
                <div
                  key={d.date}
                  className="flex-1 group relative flex items-end justify-center h-full"
                >
                  <div
                    className="w-full rounded-t bg-[#2563EB]/70 dark:bg-[#3B82F6]/70 transition-all duration-200 group-hover:bg-[#2563EB] dark:group-hover:bg-[#3B82F6]"
                    style={{
                      height: Math.max(
                        BAR_MIN_HEIGHT,
                        (d.count / maxSignup) * BAR_MAX_HEIGHT,
                      ),
                    }}
                  />
                  {/* 색상만으로 값을 전달하지 않도록 호버 시 숫자를 함께 노출 */}
                  <span className="pointer-events-none absolute -top-7 hidden group-hover:block whitespace-nowrap rounded-lg bg-[#0f172a] px-2 py-1 text-[10px] text-white dark:bg-white dark:text-[#0f172a]">
                    {d.date.slice(5)} · {d.count}명
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 인기 도시 */}
      <section className="mt-6 rounded-3xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-6">
        <h2 className="text-base font-semibold text-[#0f172a] dark:text-white/90 mb-4">
          인기 도시
        </h2>
        {!stats || stats.topCities.length === 0 ? (
          <p className="text-sm text-[#0f172a]/40 dark:text-white/25">
            데이터가 없습니다.
          </p>
        ) : (
          <ul className="space-y-3">
            {stats.topCities.map((c, i) => (
              <li key={c.cityName} className="flex items-center gap-3">
                <span className="w-5 text-sm font-bold text-[#2563EB] dark:text-[#60A5FA]">
                  {i + 1}
                </span>
                <span className="flex-1 text-sm text-[#0f172a] dark:text-white/90">
                  {c.cityName}
                </span>
                <span className="text-sm font-semibold text-[#0f172a]/50 dark:text-white/30">
                  {c.planCount.toLocaleString('ko-KR')}개
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 바로가기 */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          href="/admin/users"
          className="flex items-center gap-2 rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] px-6 py-5 text-sm font-semibold text-[#0f172a] dark:text-white/90 transition-all duration-200 hover:shadow-lg hover:scale-[1.01] focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Users size={16} className="text-[#2563EB] dark:text-[#60A5FA]" />
          회원 관리
          <ArrowRight size={14} className="ml-auto" />
        </Link>
        <Link
          href="/admin/reports"
          className="flex items-center gap-2 rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] px-6 py-5 text-sm font-semibold text-[#0f172a] dark:text-white/90 transition-all duration-200 hover:shadow-lg hover:scale-[1.01] focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Flag size={16} className="text-[#2563EB] dark:text-[#60A5FA]" />
          신고 처리
          <ArrowRight size={14} className="ml-auto" />
        </Link>
      </div>

      {/* 최근 처리 내역 */}
      <section className="mt-10">
        <h2 className="text-base font-semibold text-[#0f172a] dark:text-white/90 mb-4">
          최근 처리 내역
        </h2>
        {logs.length === 0 ? (
          <p className="text-sm text-[#0f172a]/40 dark:text-white/25">
            아직 기록이 없습니다.
          </p>
        ) : (
          <ul className="space-y-2">
            {logs.map((log) => (
              <li
                key={log.logNum}
                className="rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] px-5 py-4 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#0f172a] dark:text-white/90">
                    {log.admin?.name ?? '(삭제된 계정)'}
                  </span>
                  <span className="text-[#0f172a]/50 dark:text-white/30 break-all">
                    {log.action}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#0f172a]/40 dark:text-white/25">
                  {new Date(log.createdAt).toLocaleString('ko-KR')}
                  {log.reason && ` · ${log.reason}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
