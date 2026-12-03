'use client';
import { useRouter } from 'next/navigation';
import { MessageSquare, Send, ChevronRight } from 'lucide-react';
import Button from '@/components/common/Button';
import CommentItem from './CommentItem';
import { CommentsState } from './hooks/useComments';

interface Props {
  state: CommentsState;
  token: string | null;
  userNum: number | null;
  onReportComment: (commentNum: number) => void;
}

export default function CommentSection({ state, token, userNum, onReportComment }: Props) {
  const router = useRouter();
  const {
    comments, commentText, setCommentText, replyTarget, setReplyTarget, replyText, setReplyText,
    isCommentSubmitting, expandedReplies, toggleReplies,
    handleCommentSubmit, handleReplySubmit, handleCommentEdit, handleCommentDelete,
  } = state;

  const totalComments = comments.reduce((acc, c) => acc + 1 + c.replies.length, 0);

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-sm font-bold text-gray-900 dark:text-white/90 flex items-center gap-2">
        <MessageSquare size={15} />
        댓글
        <span className="text-gray-500 dark:text-white/55 font-normal">{totalComments}</span>
      </h2>

      {/* 댓글 목록 */}
      <div className="flex flex-col gap-3">
        {comments.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-white/55 text-center py-8">
            첫 번째 댓글을 남겨보세요
          </p>
        )}

        {comments.map((comment) => (
          <div key={comment.commentNum} className="flex flex-col gap-2">
            {/* 댓글 */}
            <CommentItem
              comment={comment}
              userNum={userNum}
              onDelete={() => void handleCommentDelete(comment.commentNum)}
              onEdit={handleCommentEdit}
              onReply={() => {
                setReplyTarget(replyTarget === comment.commentNum ? null : comment.commentNum);
                setReplyText('');
              }}
              onReport={() => onReportComment(comment.commentNum)}
              token={token}
            />

            {/* 대댓글 더보기 버튼 */}
            {comment.replies.length > 0 && (
              <button
                onClick={() => toggleReplies(comment.commentNum)}
                className="ml-8 flex items-center gap-1 text-xs text-[#2563EB] dark:text-[#60A5FA] font-semibold hover:text-[#1D4ED8] dark:hover:text-[#2563EB] transition-colors w-fit cursor-pointer"
              >
                <ChevronRight
                  size={13}
                  className={`transition-transform duration-200 ${expandedReplies.has(comment.commentNum) ? 'rotate-90' : ''}`}
                />
                {expandedReplies.has(comment.commentNum)
                  ? '답글 접기'
                  : `답글 ${comment.replies.length}개 보기`}
              </button>
            )}

            {/* 대댓글 목록 — 펼쳐진 상태에서만 표시 */}
            {expandedReplies.has(comment.commentNum) && comment.replies.map((reply) => (
              <div key={reply.commentNum} className="ml-8 flex items-start gap-2">
                <ChevronRight size={12} className="text-gray-300 dark:text-white/55 mt-3.5 flex-shrink-0" />
                <div className="flex-1">
                  <CommentItem
                    comment={reply}
                    userNum={userNum}
                    onDelete={() => void handleCommentDelete(reply.commentNum)}
                    onEdit={handleCommentEdit}
                    onReply={null}
                    onReport={() => onReportComment(reply.commentNum)}
                    token={token}
                  />
                </div>
              </div>
            ))}

            {/* 대댓글 입력창 */}
            {replyTarget === comment.commentNum && token && (
              <div className="ml-8 flex items-start gap-2">
                <ChevronRight size={12} className="text-gray-300 dark:text-white/55 mt-3.5 flex-shrink-0" />
                <div className="flex-1 flex gap-2">
                  <textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      // Enter 등록 / Shift+Enter 줄바꿈 — IME 조합 중(한글 입력)에는 무시
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void handleReplySubmit(comment.commentNum);
                      }
                    }}
                    placeholder="대댓글을 입력하세요"
                    rows={2}
                    className="flex-1 px-3 py-2 text-sm rounded-xl bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE] dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-[#2563EB]/30 dark:focus:ring-[#60A5FA]/20 focus:border-[#2563EB] transition-surface resize-none"
                  />
                  <div className="flex flex-col gap-1.5">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleReplySubmit(comment.commentNum)}
                      disabled={isCommentSubmitting || !replyText.trim()}
                      className="flex items-center gap-1"
                    >
                      <Send size={11} />
                      등록
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { setReplyTarget(null); setReplyText(''); }}
                    >
                      취소
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 댓글 입력 */}
      {token ? (
        <div className="flex gap-3 items-start">
          <textarea
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            onKeyDown={(e) => {
              // Enter 등록 / Shift+Enter 줄바꿈 — IME 조합 중(한글 입력)에는 무시
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleCommentSubmit();
              }
            }}
            placeholder="댓글을 입력하세요"
            rows={3}
            className="flex-1 px-4 py-3 text-sm rounded-2xl bg-white dark:bg-[#2c2c2e] border border-[#DBEAFE] dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-[#2563EB]/30 dark:focus:ring-[#60A5FA]/20 focus:border-[#2563EB] transition-surface resize-none"
          />
          <Button
            variant="primary"
            onClick={() => void handleCommentSubmit()}
            disabled={isCommentSubmitting || !commentText.trim()}
            className="flex items-center gap-1.5 flex-shrink-0"
          >
            <Send size={13} />
            등록
          </Button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#2c2c2e] rounded-2xl border border-[#2563EB]/20 dark:border-white/8 px-5 py-4 text-sm text-gray-500 dark:text-white/55 text-center">
          댓글을 작성하려면{' '}
          <button
            onClick={() => router.push('/login')}
            className="text-[#2563EB] dark:text-[#60A5FA] font-semibold hover:underline cursor-pointer"
          >
            로그인
          </button>
          이 필요합니다
        </div>
      )}
    </section>
  );
}
