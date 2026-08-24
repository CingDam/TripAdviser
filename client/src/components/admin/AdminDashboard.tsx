'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { nestApi } from '@/config/api.config';

interface AdminLogItem {
  logNum: number;
  admin: { name: string } | null;
  action: string;
  targetType: string | null;
  targetNum: number | null;
  reason: string | null;
  createdAt: string;
}

const RECENT_LOG_LIMIT = 5;

export default function AdminDashboard() {
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);

  useEffect(() => {
    // 미처리 신고 건수만 필요하므로 limit=1로 total만 받는다
    void nestApi
      .get<{ total: number }>('/admin/reports?page=1&limit=1')
      .then((res) => setPendingCount(res.data.total))
      .catch(() => setPendingCount(null));

    void nestApi
      .get<{ data: AdminLogItem[] }>(`/admin/logs?page=1&limit=${RECENT_LOG_LIMIT}`)
      .then((res) => setLogs(res.data.data))
      .catch(() => setLogs([]));
  }, []);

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

      <Link
        href="/admin/reports"
        className="block rounded-3xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-8 transition-all duration-200 hover:shadow-lg hover:scale-[1.01] focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        <p className="text-sm font-semibold text-[#0f172a]/50 dark:text-white/30">
          미처리 신고
        </p>
        <p className="mt-2 text-4xl font-extrabold text-[#0f172a] dark:text-white/90">
          {pendingCount ?? '—'}
          <span className="ml-1 text-base font-semibold text-[#0f172a]/40 dark:text-white/25">
            건
          </span>
        </p>
      </Link>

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
