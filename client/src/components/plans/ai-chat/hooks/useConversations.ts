'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { nestApi } from '@/config/api.config';
import usePlanStore from '@/store/usePlanStore';
import { useAuthStore } from '@/store/useAuthStore';
import { activeConversationKey, type Message } from '../types';

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt?: string;
}

interface StoredMessage {
  role: 'user' | 'ai';
  text: string;
  timestamp?: string | null;
}

interface ConversationDetail extends ConversationSummary {
  messages: StoredMessage[];
}

// 서버에 남길 모양 — 글자와 시각만. 진행 중·오류 메시지와 지난 버튼(장소 제안 등)은 저장하지 않는다
function toStored(messages: Message[]): StoredMessage[] {
  return messages
    .filter((m) => !m.isPending && !m.isError && m.text.trim())
    .map((m) => ({ role: m.role, text: m.text, ...(m.timestamp ? { timestamp: m.timestamp } : {}) }));
}

const hasUserTurn = (messages: Message[]) => messages.some((m) => m.role === 'user');

interface Options {
  messages: Message[];
  setMessages: (messages: Message[]) => void;
  loading: boolean;
}

// 로그인한 사용자의 저장된 일정이면 대화를 계정(서버)에 일정별로 남긴다 — 다른 기기에서도 이어 본다.
// 저장 전 새 일정·비로그인은 지금처럼 탭에만 두고, 일정을 저장해 번호가 생기면 그 대화를 올린다
export function useConversations({ messages, setMessages, loading }: Options) {
  const planNum = usePlanStore((s) => s.currentPlanNum);
  const token = useAuthStore((s) => s.token);
  const enabled = planNum !== null && !!token;

  const [list, setList] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveIdState] = useState<string | null>(null);
  // 탭 안에도 기억해 다시 마운트될 때 같은 대화를 이어 쓴다 — 안 그러면 탭에 복원된 대화를 새 대화로 또 올린다
  const setActiveId = useCallback((id: string | null) => {
    setActiveIdState(id);
    if (planNum === null) return;
    try {
      if (id) sessionStorage.setItem(activeConversationKey(planNum), id);
      else sessionStorage.removeItem(activeConversationKey(planNum));
    } catch { /* 저장소가 막혀도 이번 화면에서는 동작한다 */ }
  }, [planNum]);
  // 같은 일정에서 처음 한 번만 '최근 대화 열기'를 한다
  const openedPlanRef = useRef<number | null>(null);
  const prevLoadingRef = useRef(loading);
  // effect에서 최신 메시지를 읽되 메시지가 바뀔 때마다 다시 돌지 않게
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const refreshList = useCallback(async () => {
    if (planNum === null) return [];
    const { data } = await nestApi.get<ConversationSummary[]>('/ai-conversations', { params: { planNum } });
    setList(data);
    return data;
  }, [planNum]);

  const save = useCallback(async (current: Message[]) => {
    if (planNum === null || !hasUserTurn(current)) return;
    const body = { messages: toStored(current) };
    try {
      if (activeId) {
        await nestApi.patch(`/ai-conversations/${activeId}`, body);
      } else {
        const { data } = await nestApi.post<ConversationDetail>('/ai-conversations', { planNum, ...body });
        setActiveId(data.id);
      }
      await refreshList();
    } catch {
      // 저장 실패는 대화를 막지 않는다 — 탭 안의 대화는 그대로 남고 다음 턴에 다시 저장한다
    }
  }, [planNum, activeId, setActiveId, refreshList]);

  // 일정에 들어오면(또는 저장해 번호가 생기면) 목록을 불러온다.
  // 지금 대화에 질문이 이미 있으면(저장 전에 나눈 대화) 그걸 올리고, 없으면 최근 대화를 연다
  useEffect(() => {
    if (!enabled || openedPlanRef.current === planNum) return;
    openedPlanRef.current = planNum;
    void (async () => {
      try {
        // 같은 탭에서 다시 마운트됐으면 탭에 복원된 대화가 곧 그 계정 대화다 — 이어 쓰기만 한다
        let resumed: string | null = null;
        try { resumed = sessionStorage.getItem(activeConversationKey(planNum)); } catch { /* 없음으로 본다 */ }
        if (resumed) {
          setActiveIdState(resumed);
          await refreshList();
          return;
        }
        const current = messagesRef.current;
        if (hasUserTurn(current)) {
          await save(current);
          return;
        }
        const summaries = await refreshList();
        if (summaries.length === 0) return;
        const { data } = await nestApi.get<ConversationDetail>(`/ai-conversations/${summaries[0].id}`);
        setActiveId(data.id);
        setMessages(data.messages.map((m) => ({ role: m.role, text: m.text, timestamp: m.timestamp ?? undefined })));
      } catch {
        // 목록을 못 불러와도 챗봇은 쓸 수 있다 — 탭 안의 대화로 계속한다
      }
    })();
  }, [enabled, planNum, refreshList, save, setActiveId, setMessages]);

  // 한 턴이 끝날 때(답변·생성 완료) 저장한다 — 스트리밍 중 글자마다 저장하지 않는다
  useEffect(() => {
    const wasLoading = prevLoadingRef.current;
    prevLoadingRef.current = loading;
    if (enabled && wasLoading && !loading) void save(messagesRef.current);
  }, [enabled, loading, save]);

  const open = useCallback(async (id: string) => {
    const { data } = await nestApi.get<ConversationDetail>(`/ai-conversations/${id}`);
    setActiveId(data.id);
    setMessages(data.messages.map((m) => ({ role: m.role, text: m.text, timestamp: m.timestamp ?? undefined })));
  }, [setActiveId, setMessages]);

  // 새 대화 — 지금 대화는 이미 저장돼 있으므로 이어서 쓸 대화만 비운다
  const startNew = useCallback(() => setActiveId(null), [setActiveId]);

  const remove = useCallback(async (id: string) => {
    await nestApi.delete(`/ai-conversations/${id}`);
    if (id === activeId) setActiveId(null);
    await refreshList();
  }, [activeId, setActiveId, refreshList]);

  return { enabled, list, activeId, open, startNew, remove };
}
