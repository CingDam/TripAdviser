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
  community: <FileText size={11} />,
  comment: <MessageSquare size={11} />,
  review: <Star size={11} />,
};

const PAGE_LIMIT = 20;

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

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="mb-8">
        <p className="text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] mb-2 tracking-widest uppercase">
          Reports
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#0f172a] dark:text-white/90">
          신고 처리
        </h1>
        <p className="mt-2 text-sm text-[#0f172a]/50 dark:text-white/30">
          미처리 신고 {total}건 · 오래된 순
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-32 rounded-2xl bg-gray-200 dark:bg-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-3xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] py-20 text-center">
          <CheckCircle2
            size={40}
            aria-hidden="true"
            className="mx-auto mb-3 text-[#2563EB]/40 dark:text-[#60A5FA]/40"
          />
          <p className="text-base font-semibold text-[#0f172a] dark:text-white/90">
            처리할 신고가 없습니다
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {reports.map((r) => (
            <li
              key={r.reportNum}
              className="rounded-2xl border border-[#DBEAFE]/60 dark:border-white/8 bg-white dark:bg-[#2c2c2e] p-6 transition-all duration-200 hover:shadow-lg"
            >
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#EFF6FF] text-[#2563EB] dark:bg-white/8 dark:text-[#60A5FA]">
                  {TARGET_ICON[r.targetType]}
                  {TARGET_LABEL[r.targetType]}
                </span>
                {/* 색상만으로 상태를 전달하지 않도록 텍스트를 함께 표기 */}
                {r.targetDeleted && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-50 text-red-500 dark:bg-red-500/10 dark:text-red-400">
                    <Trash2 size={11} />
                    삭제됨
                  </span>
                )}
                <span className="text-xs text-[#0f172a]/40 dark:text-white/25">
                  {new Date(r.createdAt).toLocaleString('ko-KR')}
                </span>
              </div>

              <p className="text-sm text-[#0f172a] dark:text-white/90 leading-relaxed line-clamp-3 max-w-prose">
                {r.targetContent ?? '(원본이 삭제되어 내용을 볼 수 없습니다)'}
              </p>

              <div className="mt-3 text-xs text-[#0f172a]/50 dark:text-white/30">
                신고자 {r.reporterName}
                {r.reason && ` · 사유: ${r.reason}`}
              </div>

              <div className="mt-5 flex gap-2">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={pendingNum === r.reportNum}
                  onClick={() => void handle(r.reportNum, 'delete')}
                >
                  <Trash2 size={13} />
                  삭제
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pendingNum === r.reportNum}
                  onClick={() => void handle(r.reportNum, 'dismiss')}
                >
                  <Undo2 size={13} />
                  반려
                </Button>
              </div>
            </li>
          ))}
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
