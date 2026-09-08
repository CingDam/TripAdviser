'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  MessageSquare,
  Star,
  Trash2,
  Undo2,
} from 'lucide-react';
import Button from '@/components/common/Button';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { nestApi } from '@/config/api.config';

type ReportTargetType = 'community' | 'comment' | 'review';

interface ReportListItem {
  reportNum: number;
  targetType: ReportTargetType;
  targetNum: number;
  targetContent: string | null;
  targetDeleted: boolean;
  reporterName: string;
  reason: string | null;
  createdAt: string;
}

const TARGET_LABEL: Record<ReportTargetType, string> = {
  community: '게시글',
  comment: '댓글',
  review: '리뷰',
};

// 대상 종류를 색상이 아닌 아이콘으로도 구분한다
const TARGET_ICON: Record<ReportTargetType, React.ReactNode> = {
  community: <FileText size={10} />,
  comment: <MessageSquare size={10} />,
  review: <Star size={10} />,
};

const PAGE_LIMIT = 20;

const BADGE = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold';

export default function ReportListClient() {
  const { show } = useSnackbar();
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  // 처리 중인 신고 번호 — 중복 클릭으로 같은 신고가 두 번 처리되는 것을 막는다
  const [pendingNum, setPendingNum] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await nestApi.get<{ data: ReportListItem[]; total: number }>(
        `/admin/reports?page=${page}&limit=${PAGE_LIMIT}`,
      );
      setReports(res.data.data);
      setTotal(res.data.total);
    } catch {
      show('신고 목록을 불러오지 못했습니다', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, show]);

  useEffect(() => {
    void load();
  }, [load]);

  const handle = async (reportNum: number, action: 'delete' | 'dismiss') => {
    setPendingNum(reportNum);
    try {
      await nestApi.patch(`/admin/reports/${reportNum}`, { action });
      show(action === 'delete' ? '삭제 처리했습니다' : '반려했습니다', 'success');
      await load();
    } catch {
      show('처리에 실패했습니다', 'error');
    } finally {
      setPendingNum(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  // 표·카드 양쪽에서 같은 버튼 쌍을 쓴다
  const actions = (r: ReportListItem) => (
    <div className="flex gap-2">
      <Button
        variant="danger"
        size="sm"
        disabled={pendingNum === r.reportNum}
        onClick={() => void handle(r.reportNum, 'delete')}
      >
        <Trash2 size={12} />
        삭제
      </Button>
      <Button
        variant="secondary"
        size="sm"
        disabled={pendingNum === r.reportNum}
        onClick={() => void handle(r.reportNum, 'dismiss')}
      >
        <Undo2 size={12} />
        반려
      </Button>
    </div>
  );

  const typeBadge = (r: ReportListItem) => (
    <>
      <span className={`${BADGE} bg-[#EFF6FF] text-[#2563EB] dark:bg-white/8 dark:text-[#60A5FA]`}>
        {TARGET_ICON[r.targetType]}
        {TARGET_LABEL[r.targetType]}
      </span>
      {/* 색상만으로 상태를 전달하지 않도록 텍스트를 함께 표기 */}
      {r.targetDeleted && (
        <span className={`${BADGE} bg-red-50 text-red-500 dark:bg-red-500/10 dark:text-red-400`}>
          <Trash2 size={10} />
          삭제됨
        </span>
      )}
    </>
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-xl font-bold tracking-tight text-[#0f172a] dark:text-white/90">
          신고 처리
        </h1>
        <span className="text-sm text-[#0f172a]/45 dark:text-white/30">
          미처리 {total.toLocaleString('ko-KR')}건 · 오래된 순
        </span>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-200 dark:bg-white/10" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-xl border border-[#DBEAFE]/60 bg-white py-20 text-center dark:border-white/8 dark:bg-[#2c2c2e]">
          <CheckCircle2
            size={36}
            aria-hidden="true"
            className="mx-auto mb-3 text-[#2563EB]/40 dark:text-[#60A5FA]/40"
          />
          <p className="text-sm font-semibold text-[#0f172a] dark:text-white/90">
            처리할 신고가 없습니다
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#DBEAFE]/60 bg-white dark:border-white/8 dark:bg-[#2c2c2e]">
          {/* 데스크탑 — 대상·내용·신고자를 정렬된 컬럼으로 훑는다 */}
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-[#DBEAFE]/60 text-left text-xs font-semibold text-[#0f172a]/45 dark:border-white/8 dark:text-white/30">
                <th className="w-32 px-4 py-2.5 font-semibold">대상</th>
                <th className="px-4 py-2.5 font-semibold">내용</th>
                <th className="w-44 px-4 py-2.5 font-semibold">신고자 · 사유</th>
                <th className="w-36 px-4 py-2.5 font-semibold">신고 일시</th>
                {/* 액션 컬럼 — 내용 폭에 맞춰 좁히되, w-px로 짜내면 버튼 글자가 접힌다 */}
                <th className="w-0 px-4 py-2.5 whitespace-nowrap" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBEAFE]/50 dark:divide-white/8">
              {reports.map((r) => (
                <tr
                  key={r.reportNum}
                  className="transition-colors hover:bg-[#EFF6FF]/40 dark:hover:bg-white/[0.03]"
                >
                  <td className="px-4 py-3 align-top">
                    <div className="flex flex-wrap gap-1">{typeBadge(r)}</div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <p className="line-clamp-2 text-[#0f172a] dark:text-white/90">
                      {r.targetContent ?? '(원본이 삭제되어 내용을 볼 수 없습니다)'}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top text-xs text-[#0f172a]/50 dark:text-white/30">
                    {r.reporterName}
                    {r.reason && <span className="block truncate">{r.reason}</span>}
                  </td>
                  <td className="px-4 py-3 align-top text-xs tabular-nums text-[#0f172a]/45 dark:text-white/30">
                    {new Date(r.createdAt).toLocaleString('ko-KR')}
                  </td>
                  <td className="px-4 py-3 align-top whitespace-nowrap">{actions(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* 모바일 — 표는 가로 스크롤이 필요해지므로 카드로 폴백한다 */}
          <ul className="divide-y divide-[#DBEAFE]/50 md:hidden dark:divide-white/8">
            {reports.map((r) => (
              <li key={r.reportNum} className="p-4">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {typeBadge(r)}
                  <span className="text-xs text-[#0f172a]/40 dark:text-white/25">
                    {new Date(r.createdAt).toLocaleString('ko-KR')}
                  </span>
                </div>
                <p className="line-clamp-3 max-w-prose text-sm leading-relaxed text-[#0f172a] dark:text-white/90">
                  {r.targetContent ?? '(원본이 삭제되어 내용을 볼 수 없습니다)'}
                </p>
                <p className="mt-2 text-xs text-[#0f172a]/50 dark:text-white/30">
                  신고자 {r.reporterName}
                  {r.reason && ` · 사유: ${r.reason}`}
                </p>
                <div className="mt-3">{actions(r)}</div>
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
          <span className="text-sm tabular-nums text-[#0f172a]/50 dark:text-white/30">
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
