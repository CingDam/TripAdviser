'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  MailWarning,
  Search,
  ShieldCheck,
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

const BADGE = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold';

// 계정 속성 배지 — 색상만이 아니라 아이콘·텍스트로도 구분한다
// 정지 여부는 별도 '상태' 컬럼(SuspendState)이 담당하므로 여기서 다루지 않는다
const StatusBadges = ({ user }: { user: AdminUserItem }) => (
  <>
    {user.role === 'admin' && (
      <span className={`${BADGE} bg-[#EFF6FF] text-[#2563EB] dark:bg-white/8 dark:text-[#60A5FA]`}>
        <ShieldCheck size={10} />
        관리자
      </span>
    )}
    {!user.isVerified && (
      <span className={`${BADGE} bg-gray-100 text-gray-500 dark:bg-white/8 dark:text-white/55`}>
        <MailWarning size={10} />
        미인증
      </span>
    )}
  </>
);

// 정지 상태 — 정상/정지됨 둘 중 하나를 항상 표기한다.
// 빈칸(—)으로 두면 '정상'인지 '아직 안 불러온 것'인지 구분되지 않는다
const SuspendState = ({ user }: { user: AdminUserItem }) =>
  isSuspended(user.suspendedUntil) ? (
    <div className="flex flex-col items-start gap-0.5">
      <span className={`${BADGE} bg-red-50 text-red-500 dark:bg-red-500/10 dark:text-red-400`}>
        <Ban size={10} />
        정지됨
      </span>
      <span className="text-[11px] tabular-nums text-[#0f172a]/65 dark:text-white/55">
        {new Date(user.suspendedUntil).toLocaleString('ko-KR')} 해제
      </span>
    </div>
  ) : (
    <span
      className={`${BADGE} bg-[#EFF6FF]/70 text-[#0f172a]/65 dark:bg-white/5 dark:text-white/55`}
    >
      <CircleCheck size={10} />
      정상
    </span>
  );

// 정지 버튼 — 프리셋 3개를 행마다 펼치면 표가 버튼으로 뒤덮여서 드롭다운으로 접는다
const SuspendMenu = ({
  disabled,
  dropUp,
  onSelect,
}: {
  disabled: boolean;
  // 마지막 행 — 아래로 열면 표 밖으로 나가므로 위로 펼친다
  dropUp: boolean;
  onSelect: (days: number) => void;
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // 바깥을 클릭하면 닫는다 — 표에 행이 많아 열린 메뉴가 겹쳐 보이는 것을 막는다
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <Button
        variant="danger"
        size="sm"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        정지
      </Button>
      {open && (
        <div
          role="menu"
          className={`absolute right-0 z-10 w-24 overflow-hidden rounded-xl border border-[#DBEAFE] bg-white shadow-lg dark:border-white/10 dark:bg-[#2c2c2e] ${
            dropUp ? 'bottom-full mb-1' : 'mt-1'
          }`}
        >
          {SUSPEND_PRESETS.map((p) => (
            <button
              key={p.days}
              role="menuitem"
              className="block w-full cursor-pointer px-3 py-2 text-left text-xs text-[#0f172a]/70 transition-colors hover:bg-[#EFF6FF] hover:text-red-500 dark:text-white/60 dark:hover:bg-white/8 dark:hover:text-red-400"
              onClick={() => {
                setOpen(false);
                onSelect(p.days);
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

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
    <div>
      <div className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-xl font-bold tracking-tight text-[#0f172a] dark:text-white/90">
          회원 관리
        </h1>
        <span className="text-sm tabular-nums text-[#0f172a]/65 dark:text-white/55">
          총 {total.toLocaleString('ko-KR')}명
        </span>
      </div>

      {/* 검색 — Enter 또는 버튼 클릭 시점에만 조회한다 */}
      <div className="mb-4 flex max-w-md gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) search();
          }}
          placeholder="이름 또는 이메일 검색"
          className="flex-1 rounded-xl border border-[#DBEAFE] bg-white px-3 py-2 text-sm text-[#0f172a] outline-none placeholder:text-[#0f172a]/30 focus-visible:ring-2 focus-visible:ring-[#2563EB] dark:border-white/10 dark:bg-[#2c2c2e] dark:text-white/90 dark:placeholder:text-white/20"
        />
        <Button variant="primary" size="sm" onClick={search}>
          <Search size={14} />
          검색
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-200 dark:bg-white/10" />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-xl border border-[#DBEAFE]/60 bg-white py-20 text-center dark:border-white/8 dark:bg-[#2c2c2e]">
          <UserX
            size={36}
            aria-hidden="true"
            className="mx-auto mb-3 text-[#0f172a]/25 dark:text-white/55"
          />
          <p className="text-sm font-semibold text-[#0f172a] dark:text-white/90">
            검색 결과가 없습니다
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#DBEAFE]/60 bg-white dark:border-white/8 dark:bg-[#2c2c2e]">
          {/* overflow-hidden을 쓰지 않는다 — 정지 드롭다운이 컨테이너 경계에서 잘린다.
              모서리는 헤더·마지막 행 셀의 반경으로 처리한다 */}
          {/* 데스크탑 — 정렬된 컬럼으로 20행을 훑기 쉽게 한다 */}
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-[#DBEAFE]/60 text-left text-xs font-semibold text-[#0f172a]/65 dark:border-white/8 dark:text-white/55">
                <th className="rounded-tl-xl px-4 py-2.5 font-semibold">회원</th>
                <th className="px-4 py-2.5 font-semibold">이메일</th>
                <th className="px-4 py-2.5 font-semibold">가입일</th>
                <th className="px-4 py-2.5 font-semibold">상태</th>
                {/* 액션 컬럼 — 내용 폭에 맞춰 좁히되, w-px로 짜내면 버튼 글자가 접힌다 */}
                <th className="w-0 rounded-tr-xl px-4 py-2.5 whitespace-nowrap" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBEAFE]/50 dark:divide-white/8">
              {users.map((u, i) => (
                <tr
                  key={u.userNum}
                  className="transition-colors last:[&>td:first-child]:rounded-bl-xl last:[&>td:last-child]:rounded-br-xl hover:bg-[#EFF6FF]/40 dark:hover:bg-white/[0.03]"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#0f172a] dark:text-white/90">
                        {u.name}
                      </span>
                      <StatusBadges user={u} />
                    </div>
                  </td>
                  <td className="max-w-[220px] truncate px-4 py-2.5 text-[#0f172a]/65 dark:text-white/55">
                    {u.email ?? '(소셜 전용 계정)'}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-[#0f172a]/65 dark:text-white/55">
                    {new Date(u.createdAt).toLocaleDateString('ko-KR')}
                  </td>
                  <td className="px-4 py-2.5">
                    <SuspendState user={u} />
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {/* 관리자 계정은 서버에서도 정지를 거부하므로 버튼을 노출하지 않는다 */}
                    {u.role !== 'admin' &&
                      (isSuspended(u.suspendedUntil) ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={pendingNum === u.userNum}
                          onClick={() => void suspend(u.userNum, 0)}
                        >
                          해제
                        </Button>
                      ) : (
                        <SuspendMenu
                          disabled={pendingNum === u.userNum}
                          dropUp={i === users.length - 1 && users.length > 1}
                          onSelect={(days) => void suspend(u.userNum, days)}
                        />
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* 모바일 — 표는 가로 스크롤이 필요해지므로 카드로 폴백한다 */}
          <ul className="divide-y divide-[#DBEAFE]/50 md:hidden dark:divide-white/8">
            {users.map((u) => (
              <li key={u.userNum} className="p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#0f172a] dark:text-white/90">
                    {u.name}
                  </span>
                  <StatusBadges user={u} />
                  <SuspendState user={u} />
                </div>
                <p className="mt-1 text-xs break-all text-[#0f172a]/65 dark:text-white/55">
                  {u.email ?? '(소셜 전용 계정)'} · 가입{' '}
                  {new Date(u.createdAt).toLocaleDateString('ko-KR')}
                </p>
                {u.role !== 'admin' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {isSuspended(u.suspendedUntil) ? (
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
            ))}
          </ul>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft size={14} />
            이전
          </Button>
          <span className="text-sm tabular-nums text-[#0f172a]/65 dark:text-white/55">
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
