'use client';
import { useState } from 'react';
import { nestApi } from '@/config/api.config';
import { useSnackbar } from '@/components/common/SnackbarProvider';

export interface ReportTarget {
  type: 'post' | 'comment';
  id: number;
}

// 게시글·댓글 신고 모달 상태와 접수
export function useReport() {
  const { show } = useSnackbar();

  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [isReporting, setIsReporting] = useState(false);

  const closeReport = () => {
    setReportTarget(null);
    setReportReason('');
  };

  const handleReport = async () => {
    if (!reportTarget) return;
    setIsReporting(true);
    try {
      if (reportTarget.type === 'post') {
        await nestApi.post(`/community/${reportTarget.id}/report`, { reason: reportReason || null });
      } else {
        await nestApi.post(`/community/comment/${reportTarget.id}/report`, { reason: reportReason || null });
      }
      show('신고가 접수되었습니다', 'success');
      setReportTarget(null);
      setReportReason('');
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) show('이미 신고한 항목입니다', 'warning');
      else show('신고에 실패했습니다', 'error');
    } finally {
      setIsReporting(false);
    }
  };

  return {
    reportTarget,
    setReportTarget,
    reportReason,
    setReportReason,
    isReporting,
    closeReport,
    handleReport,
  };
}
