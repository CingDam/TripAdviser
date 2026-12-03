'use client';
import { Flag, X } from 'lucide-react';
import Button from '@/components/common/Button';
import ModalOverlay from '@/components/common/ModalOverlay';
import { ReportTarget } from './hooks/useReport';

interface Props {
  target: ReportTarget;
  reason: string;
  onReasonChange: (reason: string) => void;
  isReporting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

export default function ReportModal({ target, reason, onReasonChange, isReporting, onClose, onSubmit }: Props) {
  return (
    <ModalOverlay
      label={target.type === 'post' ? '게시글 신고' : '댓글 신고'}
      onClose={onClose}
    >
      <div
        className="relative w-full max-w-sm max-h-full overflow-y-auto bg-white dark:bg-[#2c2c2e] rounded-3xl shadow-2xl p-6 flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag size={15} className="text-red-400" />
            <h2 className="text-base font-bold text-gray-900 dark:text-white/90">
              {target.type === 'post' ? '게시글 신고' : '댓글 신고'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:text-white/55 dark:hover:text-white/70 dark:hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
        <p className="text-sm text-gray-500 dark:text-white/55 leading-relaxed">
          부적절한 콘텐츠를 신고해 주세요. 검토 후 조치하겠습니다.
        </p>
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-gray-500 dark:text-white/55">신고 사유 (선택)</label>
          <textarea
            value={reason}
            onChange={(e) => onReasonChange(e.target.value)}
            placeholder="신고 이유를 간략히 적어주세요"
            rows={3}
            maxLength={200}
            className="w-full px-4 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-[#1c1c1e] border border-[#DBEAFE] dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-red-300/30 focus:border-red-300 dark:focus:border-red-500/40 transition-surface resize-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <button
            type="button"
            onClick={onSubmit}
            disabled={isReporting}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-red-500 hover:bg-red-600 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isReporting ? '신고 중...' : '신고하기'}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}
