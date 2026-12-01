'use client';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Eye, Heart, MapPin, Trash2, Pencil,
  MessageSquare, Send, X, ChevronRight, Flag,
} from 'lucide-react';
import { nestApi } from '@/config/api.config';
import { useAuthStore } from '@/store/useAuthStore';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import Button from '@/components/common/Button';
import ModalOverlay from '@/components/common/ModalOverlay';
import CommentItem from './CommentItem';
import AttachedPlanCard from './AttachedPlanCard';
import { Post, Comment } from '@/types/community';
import { formatDateTime } from '@/utils/date';

interface Props {
  id: number;
}

export default function CommunityDetailClient({ id }: Props) {
  const router = useRouter();
  const { show } = useSnackbar();
  const { token, userNum } = useAuthStore();

  const [post, setPost] = useState<Post | null>(null);
  const [likeCount, setLikeCount] = useState(0);
  const [liked, setLiked] = useState(false);
  // 좋아요 요청 진행 중 플래그 — 응답이 느릴 때 연타로 토글이 중첩돼 상대방에게 알림이 여러 번 가는 것 방지
  const isLikingRef = useRef(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // 게시글 수정 모달
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);

  // 삭제 확인 상태
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmDeleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 댓글 입력
  const [commentText, setCommentText] = useState('');
  // 대댓글 입력 — 부모 commentNum을 키로 사용
  const [replyTarget, setReplyTarget] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isCommentSubmitting, setIsCommentSubmitting] = useState(false);

  // 대댓글 펼침 상태 — 기본 접힘, Set에 있으면 펼쳐진 상태
  const [expandedReplies, setExpandedReplies] = useState<Set<number>>(new Set());

  const toggleReplies = (commentNum: number) => {
    setExpandedReplies((prev) => {
      const next = new Set(prev);
      if (next.has(commentNum)) next.delete(commentNum);
      else next.add(commentNum);
      return next;
    });
  };

  useEffect(() => {
    void loadAll();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadAll = async () => {
    setIsLoading(true);
    try {
      const [postRes, likeRes, commentRes] = await Promise.all([
        nestApi.get<Post>(`/community/${id}`),
        nestApi.get<{ count: number }>(`/community/${id}/like`),
        nestApi.get<Comment[]>(`/community/${id}/comments`),
      ]);
      setPost(postRes.data);
      setLikeCount(likeRes.data.count);
      setComments(commentRes.data);
    } catch {
      show('게시글을 불러오지 못했습니다', 'error');
      router.replace('/community');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLike = async () => {
    if (!token) {
      show('로그인이 필요합니다', 'warning');
      return;
    }
    // 이전 토글 요청이 끝나기 전 연타 무시 — 중복 토글로 알림이 여러 번 가는 것 차단
    if (isLikingRef.current) return;
    isLikingRef.current = true;
    try {
      const res = await nestApi.post<{ liked: boolean }>(`/community/${id}/like`);
      setLiked(res.data.liked);
      setLikeCount((prev) => (res.data.liked ? prev + 1 : prev - 1));
    } catch {
      show('오류가 발생했습니다', 'error');
    } finally {
      isLikingRef.current = false;
    }
  };

  const openEdit = () => {
    if (!post) return;
    setEditTitle(post.title);
    setEditContent(post.content);
    setIsEditOpen(true);
  };

  const handleEditSubmit = async () => {
    if (!editTitle.trim() || !editContent.trim()) {
      show('제목과 내용을 입력해주세요', 'warning');
      return;
    }
    setIsEditSubmitting(true);
    try {
      const res = await nestApi.patch<Post>(`/community/${id}`, {
        title: editTitle.trim(),
        content: editContent.trim(),
      });
      setPost(res.data);
      setIsEditOpen(false);
      show('수정되었습니다', 'success');
    } catch {
      show('수정에 실패했습니다', 'error');
    } finally {
      setIsEditSubmitting(false);
    }
  };

  const handleDeleteClick = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      // 3초 후 확인 상태 자동 해제
      confirmDeleteTimerRef.current = setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
    void handleDeleteConfirm();
  };

  const handleDeleteConfirm = async () => {
    try {
      await nestApi.delete(`/community/${id}`);
      show('게시글이 삭제되었습니다', 'info');
      router.replace('/community');
    } catch {
      show('삭제에 실패했습니다', 'error');
      setConfirmDelete(false);
    }
  };

  const handleCommentSubmit = async () => {
    if (!commentText.trim()) return;
    setIsCommentSubmitting(true);
    try {
      await nestApi.post(`/community/${id}/comments`, { content: commentText.trim() });
      setCommentText('');
      const res = await nestApi.get<Comment[]>(`/community/${id}/comments`);
      setComments(res.data);
    } catch {
      show('댓글 등록에 실패했습니다', 'error');
    } finally {
      setIsCommentSubmitting(false);
    }
  };

  const handleReplySubmit = async (parentCommentNum: number) => {
    if (!replyText.trim()) return;
    setIsCommentSubmitting(true);
    try {
      await nestApi.post(`/community/${id}/comments`, {
        content: replyText.trim(),
        parentCommentNum,
      });
      setReplyText('');
      setReplyTarget(null);
      const res = await nestApi.get<Comment[]>(`/community/${id}/comments`);
      setComments(res.data);
      // 방금 등록한 댓글의 대댓글이 보이도록 자동 펼침
      setExpandedReplies((prev) => new Set(prev).add(parentCommentNum));
    } catch {
      show('대댓글 등록에 실패했습니다', 'error');
    } finally {
      setIsCommentSubmitting(false);
    }
  };

  const handleCommentEdit = async (commentNum: number, content: string) => {
    try {
      await nestApi.patch(`/community/${id}/comments/${commentNum}`, { content });
      const res = await nestApi.get<Comment[]>(`/community/${id}/comments`);
      setComments(res.data);
    } catch {
      show('댓글 수정에 실패했습니다', 'error');
    }
  };

  const handleCommentDelete = async (commentNum: number) => {
    try {
      await nestApi.delete(`/community/${id}/comments/${commentNum}`);
      const res = await nestApi.get<Comment[]>(`/community/${id}/comments`);
      setComments(res.data);
    } catch {
      show('댓글 삭제에 실패했습니다', 'error');
    }
  };

  // 신고 모달 상태
  const [reportTarget, setReportTarget] = useState<{ type: 'post' | 'comment'; id: number } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [isReporting, setIsReporting] = useState(false);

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

  // 첨부된 일정을 내 일정으로 복제 후 새로 만든 plan 페이지로 이동
  const [isCloning, setIsCloning] = useState(false);
  const handleClonePlan = async () => {
    if (!token) {
      show('로그인이 필요합니다', 'warning');
      return;
    }
    setIsCloning(true);
    try {
      const res = await nestApi.post<{ planNum: number }>(`/community/${id}/clone-plan`);
      show('내 일정으로 복사했습니다', 'success');
      // 복사된 일정은 마이페이지의 일정 상세에서 확인·편집 가능
      router.push(`/mypage/${res.data.planNum}`);
    } catch {
      show('일정 가져오기에 실패했습니다', 'error');
    } finally {
      setIsCloning(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-[#1c1c1e]">
        <div className="max-w-3xl mx-auto px-4 py-12 flex flex-col gap-6">
          <div className="skeleton h-8 w-24 rounded-xl" />
          <div className="bg-white dark:bg-[#2c2c2e] rounded-3xl p-8 flex flex-col gap-4 border border-[#2563EB]/20 dark:border-white/8">
            <div className="skeleton h-6 w-2/3 rounded-full" />
            <div className="skeleton h-4 w-1/3 rounded-full" />
            <div className="flex flex-col gap-2 mt-4">
              <div className="skeleton h-4 w-full rounded-full" />
              <div className="skeleton h-4 w-full rounded-full" />
              <div className="skeleton h-4 w-3/4 rounded-full" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!post) return null;

  const isOwner = userNum !== null && post.user.userNum === userNum;
  const totalComments = comments.reduce((acc, c) => acc + 1 + c.replies.length, 0);

  return (
    <div className="min-h-screen bg-white dark:bg-[#1c1c1e]">
      <div className="max-w-3xl mx-auto px-4 py-12 flex flex-col gap-6">

        {/* 뒤로가기 */}
        <button
          onClick={() => router.push('/community')}
          className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-white/55 hover:text-gray-700 dark:hover:text-white/70 transition-colors w-fit cursor-pointer"
        >
          <ArrowLeft size={15} />
          목록으로
        </button>

        {/* 게시글 본문 */}
        <article className="bg-white dark:bg-[#2c2c2e] rounded-3xl p-8 border border-[#2563EB]/20 dark:border-white/8 shadow-sm flex flex-col gap-5">
          {/* 도시 태그 */}
          {post.city && (
            <span className="flex items-center gap-1 text-xs text-[#2563EB] dark:text-[#60A5FA] font-semibold w-fit">
              <MapPin size={11} />
              {post.city.cityName} · {post.city.country}
            </span>
          )}

          {/* 제목 */}
          <h1 className="select-text text-2xl md:text-3xl font-extrabold tracking-tight text-[#0f172a] dark:text-white leading-snug break-keep [overflow-wrap:anywhere]">
            {post.title}
          </h1>

          {/* 작성자·날짜·조회수 */}
          <div className="flex items-center justify-between pb-5 border-b border-gray-100 dark:border-white/8">
            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-white/55">
              <span className="font-semibold text-gray-600 dark:text-white/60">{post.user.name}</span>
              <span>·</span>
              <span>{formatDateTime(post.createdAt)}</span>
            </div>
            <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-white/55">
              <Eye size={12} />
              {post.viewCount}
            </span>
          </div>

          {/* 본문 */}
          <p className="select-text text-sm text-gray-700 dark:text-white/70 leading-relaxed whitespace-pre-wrap">
            {post.content}
          </p>

          {/* 첨부된 일정 카드 */}
          {post.plan && (
            <AttachedPlanCard
              plan={post.plan}
              isOwnPost={isOwner}
              isCloning={isCloning}
              onClone={() => void handleClonePlan()}
            />
          )}

          {/* 첨부 이미지 */}
          {post.images && post.images.length > 0 && (
            <div className="flex flex-col gap-3 pt-2">
              {post.images.map((img) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={img.imageNum}
                  src={img.imageUrl}
                  alt="첨부 이미지"
                  loading="lazy"
                  className="w-full rounded-2xl object-cover border border-[#2563EB]/20 dark:border-white/8"
                />
              ))}
            </div>
          )}

          {/* 좋아요 + 수정/삭제 버튼 */}
          <div className="flex items-center justify-between pt-5 border-t border-gray-100 dark:border-white/8">
            {/* 좋아요 버튼 */}
            <button
              onClick={() => void handleLike()}
              className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold transition-colors cursor-pointer border
                ${liked
                  ? 'border-[#2563EB] text-[#2563EB] bg-[#2563EB]/10 dark:border-[#60A5FA]/50 dark:text-[#60A5FA] dark:bg-[#60A5FA]/10'
                  : 'border-[#DBEAFE] text-[#0f172a]/65 hover:border-[#2563EB] hover:text-[#2563EB] dark:border-white/8 dark:text-white/55 dark:hover:border-[#60A5FA]/40 dark:hover:text-[#60A5FA]'
                }`}
            >
              <Heart size={14} className={liked ? 'fill-current' : ''} />
              <span>{likeCount}</span>
            </button>

            <div className="flex gap-2">
              {/* 수정/삭제 — 작성자만 표시 */}
              {isOwner && (
                <>
                  <Button variant="secondary" size="sm" onClick={openEdit} className="flex items-center gap-1">
                    <Pencil size={12} />
                    수정
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleDeleteClick}
                    className={`flex items-center gap-1 ${
                      confirmDelete
                        ? 'border-red-400 dark:border-red-500/60 text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-500/10'
                        : ''
                    }`}
                  >
                    <Trash2 size={12} />
                    {confirmDelete ? '확인' : '삭제'}
                  </Button>
                </>
              )}
              {/* 신고 — 비로그인 또는 본인 게시글엔 표시 안 함 */}
              {token && !isOwner && (
                <button
                  type="button"
                  onClick={() => setReportTarget({ type: 'post', id: post.communityNum })}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-gray-500 hover:text-red-400 dark:text-white/55 dark:hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Flag size={11} />
                  신고
                </button>
              )}
            </div>
          </div>
        </article>

        {/* 댓글 섹션 */}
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
                  onReport={() => setReportTarget({ type: 'comment', id: comment.commentNum })}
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
                        onReport={() => setReportTarget({ type: 'comment', id: reply.commentNum })}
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
      </div>

      {/* 신고 모달 */}
      {reportTarget && (
        <ModalOverlay
          label={reportTarget.type === 'post' ? '게시글 신고' : '댓글 신고'}
          onClose={() => { setReportTarget(null); setReportReason(''); }}
        >
          <div
            className="relative w-full max-w-sm max-h-full overflow-y-auto bg-white dark:bg-[#2c2c2e] rounded-3xl shadow-2xl p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag size={15} className="text-red-400" />
                <h2 className="text-base font-bold text-gray-900 dark:text-white/90">
                  {reportTarget.type === 'post' ? '게시글 신고' : '댓글 신고'}
                </h2>
              </div>
              <button
                onClick={() => { setReportTarget(null); setReportReason(''); }}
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
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="신고 이유를 간략히 적어주세요"
                rows={3}
                maxLength={200}
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-[#1c1c1e] border border-[#DBEAFE] dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-red-300/30 focus:border-red-300 dark:focus:border-red-500/40 transition-surface resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { setReportTarget(null); setReportReason(''); }}>취소</Button>
              <button
                type="button"
                onClick={() => void handleReport()}
                disabled={isReporting}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-red-500 hover:bg-red-600 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isReporting ? '신고 중...' : '신고하기'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* 수정 모달 */}
      {isEditOpen && (
        <ModalOverlay label="게시글 수정" onClose={() => setIsEditOpen(false)}>
          <div
            className="relative w-full max-w-lg max-h-full overflow-y-auto bg-white dark:bg-[#2c2c2e] rounded-3xl shadow-2xl p-6 flex flex-col gap-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 dark:text-white/90">게시글 수정</h2>
              <button
                onClick={() => setIsEditOpen(false)}
                aria-label="닫기"
                className="w-8 h-8 rounded-xl flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-100 dark:text-white/55 dark:hover:text-white/70 dark:hover:bg-white/8 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-gray-500 dark:text-white/55">제목</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                maxLength={100}
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-[#1c1c1e] border border-[#DBEAFE] dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-[#2563EB]/30 dark:focus:ring-[#60A5FA]/20 focus:border-[#2563EB] transition-surface"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-gray-500 dark:text-white/55">내용</label>
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={6}
                className="w-full px-4 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-[#1c1c1e] border border-[#DBEAFE] dark:border-white/8 text-gray-900 dark:text-white/90 placeholder:text-gray-500 dark:placeholder:text-white/55 outline-none focus:ring-2 focus:ring-[#2563EB]/30 dark:focus:ring-[#60A5FA]/20 focus:border-[#2563EB] transition-surface resize-none leading-relaxed"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setIsEditOpen(false)}>취소</Button>
              <Button variant="primary" onClick={() => void handleEditSubmit()} disabled={isEditSubmitting}>
                {isEditSubmitting ? '수정 중...' : '저장'}
              </Button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  );
}
