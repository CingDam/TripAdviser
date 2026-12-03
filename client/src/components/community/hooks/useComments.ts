'use client';
import { useState } from 'react';
import { nestApi } from '@/config/api.config';
import { useSnackbar } from '@/components/common/SnackbarProvider';
import { Comment } from '@/types/community';

// 게시글 상세의 댓글·대댓글 상태와 등록·수정·삭제
export function useComments(id: number) {
  const { show } = useSnackbar();

  const [comments, setComments] = useState<Comment[]>([]);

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

  return {
    comments,
    setComments,
    commentText,
    setCommentText,
    replyTarget,
    setReplyTarget,
    replyText,
    setReplyText,
    isCommentSubmitting,
    expandedReplies,
    toggleReplies,
    handleCommentSubmit,
    handleReplySubmit,
    handleCommentEdit,
    handleCommentDelete,
  };
}

export type CommentsState = ReturnType<typeof useComments>;
