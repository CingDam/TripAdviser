'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  ShieldCheck,
  Ban,
  MailWarning,
  UserX,
} from 'lucide-react';
import Button from '@/components/common/Button';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { nestApi } from '@/config/api.config';

interface AdminUserItem {
  userNum: number;
  name: string;
  email: string | null;
  role: 'user' | 'admin';
  isVerified: boolean;
  suspendedUntil: string | null;
  createdAt: string;
}

const PAGE_LIMIT = 20;
// 정지 기간 선택지 — 운영에서 실제로 쓰는 단위만 둔다
const SUSPEND_PRESETS = [
  { days: 3, label: '3일' },
  { days: 7, label: '7일' },
  { days: 30, label: '30일' },
] as const;

// 타입 가드로 선언 — 호출부에서 until이 string으로 좁혀져 non-null 단언이 필요 없다
const isSuspended = (until: string | null): until is string =>
  until !== null && new Date(until).getTime() > Date.now();

export default function UserListClient() {
  const { show } = useSnackbar();
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  // 입력 중인 검색어와 실제 조회에 쓰는 검색어를 분리 — 타이핑마다 요청하지 않는다
  const [input, setInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [pendingNum, setPendingNum] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await nestApi.get<{ data: AdminUserItem[]; total: number }>(
        `/admin/users?page=${page}&limit=${PAGE_LIMIT}&keyword=${encodeURIComponent(keyword)}`,
      );
      setUsers(res.data.data);
      setTotal(res.data.total);
    } catch {
      show('회원 목록을 불러오지 못했습니다', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, keyword, show]);

  useEffect(() => {
    void load();
  }, [load]);

  const search = () => {
    setPage(1);
    setKeyword(input);
  };

  const suspend = async (userNum: number, days: number) => {
    setPendingNum(userNum);
    try {
      await nestApi.patch(`/admin/users/${userNum}/suspend`, { days });
      show(days === 0 ? '정지를 해제했습니다' : `${days}일간 정지했습니다`, 'success');
      await load();
    } catch {
      show('처리에 실패했습니다', 'error');
    } finally {
      setPendingNum(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="mb-8">
        <p className="text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] mb-2 tracking-widest uppercase">
          Users
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0f172a] dark:text-white/90">
          회원 관리
        </h1>
        <p className="mt-2 text-sm text-[#0f172a]/50 dark:text-white/30">
          총 {total.toLocaleString('ko-KR')}명
        </p>
      </div>

      {/* 검색 — Enter 또는 버튼 클릭 시점에만 조회한다 */}
      <div className="mb-6 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') search();
          }}
          placeholder="이름 또는 이메일 검색"
          className="flex-1 rounded-xl border border-[#DBEAFE] dark:border-white/10 bg-white dark:bg-[#2c2c2e] px-4 py-2.5 text-sm text-[#0f172a] dark:text-white/90 placeholder:text-[#0f172a]/30 dark:placeholder:text-white/20 focus-visible:ring-2 focus-visible:ring-[#2563EB] outline-none"
        />
        <Button variant="primary" onClick={search}>
          <Search size={14} />
          검색
        </Button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-20 rounded-2xl bg-gray-200 dark:bg-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-3xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] py-20 text-center">
          <UserX
            size={40}
            aria-hidden="true"
            className="mx-auto mb-3 text-[#0f172a]/25 dark:text-white/20"
          />
          <p className="text-base font-semibold text-[#0f172a] dark:text-white/90">
            검색 결과가 없습니다
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {users.map((u) => {
            const suspended = isSuspended(u.suspendedUntil);
            const isAdmin = u.role === 'admin';
            return (
              <li
                key={u.userNum}
                className="rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-5 transition-all duration-200 hover:shadow-lg"
              >
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-sm font-semibold text-[#0f172a] dark:text-white/90">
                    {u.name}
                  </span>
                  {/* 상태는 색상만이 아니라 텍스트로도 구분한다 */}
                  {isAdmin && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold bg-[#EFF6FF] text-[#2563EB] dark:bg-white/8 dark:text-[#60A5FA]">
                      <ShieldCheck size={11} />
                      관리자
                    </span>
                  )}
                  {suspended && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold bg-red-50 text-red-500 dark:bg-red-500/10 dark:text-red-400">
                      <Ban size={11} />
                      정지됨
                    </span>
                  )}
                  {!u.isVerified && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold bg-gray-100 text-gray-500 dark:bg-white/8 dark:text-white/40">
                      <MailWarning size={11} />
                      미인증
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#0f172a]/50 dark:text-white/30 break-all">
                  {u.email ?? '(소셜 전용 계정)'} · 가입{' '}
                  {new Date(u.createdAt).toLocaleDateString('ko-KR')}
                  {isSuspended(u.suspendedUntil) &&
                    ` · 해제 ${new Date(u.suspendedUntil).toLocaleString('ko-KR')}`}
                </p>

                {/* 관리자 계정은 서버에서도 정지를 거부하므로 버튼을 노출하지 않는다 */}
                {!isAdmin && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {suspended ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={pendingNum === u.userNum}
                        onClick={() => void suspend(u.userNum, 0)}
                      >
                        정지 해제
                      </Button>
                    ) : (
                      SUSPEND_PRESETS.map((p) => (
                        <Button
                          key={p.days}
                          variant="danger"
                          size="sm"
                          disabled={pendingNum === u.userNum}
                          onClick={() => void suspend(u.userNum, p.days)}
                        >
                          {p.label} 정지
                        </Button>
                      ))
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft size={14} />
            이전
          </Button>
          <span className="text-sm text-[#0f172a]/50 dark:text-white/30">
            {page} / {totalPages}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            다음
            <ChevronRight size={14} />
          </Button>
        </div>
      )}
    </div>
  );
}
