'use client';
import { useState, useRef, useEffect } from 'react';
import { nestApi } from '@/config/api.config';
import usePlanStore from '@/store/usePlanStore';
import { Message, ThinkingStep, ChatAction, GenerateAction, chatSessionKey, nowHHMM, relativeDayLabel, mergeStyles, STYLE_MAX } from '../types';
import { detectCityInText, detectNearbyCategory } from '../utils/detect';
import { buildFollowUpChips } from '../utils/chips';
import { runFullGenerate, type BudgetEstimate } from '../utils/fullGenerate';

// ai-server ChatRequest 상한과 같다 — 넘으면 요청 전체가 422로 거부돼 다음 질문부터 대화가 끊긴다
const HISTORY_TEXT_MAX = 1000;
const MESSAGE_MAX = 500;
// 예산 안내 단위 — 원 → 만원
const MAN_WON = 10_000;

// 예산을 정했을 때 결과 메시지 끝에 붙이는 예상 경비 안내
function budgetSummary(est: BudgetEstimate | null, budget: number): string {
  if (!est) return '';
  const estimateMan = Math.round(est.estimated_total_krw / MAN_WON);
  const budgetMan = Math.round(budget / MAN_WON);
  return est.over_budget
    ? `\n예상 경비는 약 ${estimateMan}만원으로 예산(${budgetMan}만원)보다 ${estimateMan - budgetMan}만원 많아요. 일부 장소를 바꿔 보세요.`
    : `\n예상 경비 약 ${estimateMan}만원으로 예산(${budgetMan}만원) 안에 맞췄어요.`;
}

function calcCenterCoord(dayPlans: import('@/store/usePlanStore').DayPlan[]): { lat: number; lng: number } | null {
  const coords = dayPlans
    .flatMap((dp) => dp.places.filter((p) => !p.slotType))
    .map((p) => p.location)
    .filter((l) => l && l.lat !== 0 && l.lng !== 0);
  if (coords.length === 0) return null;
  const lat = coords.reduce((s, c) => s + c.lat, 0) / coords.length;
  const lng = coords.reduce((s, c) => s + c.lng, 0) / coords.length;
  return { lat, lng };
}

export function useChatMessages(city: string, cityKeywords: string[]) {
  const dayPlans = usePlanStore((s) => s.dayPlans);
  const addPlaceToDayPlan = usePlanStore((s) => s.addPlaceToDayPlan);
  const reorderDayPlan = usePlanStore((s) => s.reorderDayPlan);
  const dayCities = usePlanStore((s) => s.dayCities);
  const setDayCities = usePlanStore((s) => s.setDayCities);
  const setAiBusy = usePlanStore((s) => s.setAiBusy);
  const hotelName = usePlanStore((s) => s.tripConfig.hotel?.name ?? null);
  // 항공편 시각 — 첫날·마지막날 가용시간 신호로 chat/generate 요청에 첨부
  const arrivalTime = usePlanStore((s) => s.tripConfig.arrivalTime);
  const departureTime = usePlanStore((s) => s.tripConfig.departureTime);
  // 1인 예산 — 자동생성 요청에 붙이고 결과에 예상 경비를 덧붙인다
  const budget = usePlanStore((s) => s.tripConfig.budget);
  // 지도 현재 위치 — 일정에 장소가 없어도 nearby 검색 가능하도록 fallback용
  const currentLatLng = usePlanStore((s) => s.currentLatLng);
  // 일정 단위 sessionStorage 키 — 수정 모드는 planNum, 신규는 도시명으로 구분
  const currentPlanNum = usePlanStore((s) => s.currentPlanNum);
  const sessionKey = chatSessionKey(currentPlanNum, city);

  const [initialMessages] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = sessionStorage.getItem(sessionKey);
        if (raw) {
          const saved = JSON.parse(raw) as { city: string; messages: Message[] };
          if (saved.city === city && saved.messages.length > 0) {
            // 진행 중(isPending) 메시지는 새로고침으로 작업이 이미 죽었는데 타이핑 점·진행 막대가
            // 영구히 남는다 — 복원 시 중단 안내로 치환해 '멈춘 진행 중' 상태를 없앤다
            const cleaned = saved.messages.map((m): Message =>
              m.isPending
                ? { ...m, text: '페이지를 벗어나 작업이 중단되었어요. 일정 패널을 확인하고 필요하면 다시 요청해 주세요.', isPending: undefined, progress: undefined }
                : m,
            );
            return cleaned;
          }
        }
      } catch { /* 파싱 실패 시 초기값 */ }
    }
    const initial: Message = {
      role: 'ai',
      text: city
        ? `안녕하세요. **${city}** 여행을 준비하고 계시는군요.\n가고 싶은 곳을 말하면 장소를 찾아 일정에 넣을 수 있게 제안하고, 날씨·이동 시간·예산도 알려드려요.`
        : '안녕하세요. 여행지를 먼저 선택해 주세요.\n도시가 정해지면 맞춤 일정과 실용적인 팁을 바로 안내해 드릴 수 있습니다.',
      timestamp: nowHHMM(),
    };
    return [initial];
  });

  // 여행 스타일은 일정 설정(스토어)이다 — 마법사·설정 창에서 고르고, 대화 저장소에는 두지 않는다
  const travelStyle = usePlanStore((s) => s.travelStyle);
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  // 대화 세대 — reset마다 증가. 진행 중이던 스트림·생성 콜백이 초기화된 새 대화를 덧칠하지 못하게,
  // 시작 시점 세대와 다르면 setMessages를 건너뛴다
  const epochRef = useRef(0);
  const streamingTextRef = useRef('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify({ city, messages }));
    } catch { /* 용량 초과 무시 */ }
  }, [sessionKey, city, messages]);

  function reset() {
    // 진행 중 응답·생성을 먼저 끊는다 — 안 끊으면 스트림 콜백이 초기화된 대화에 이전 답변을 덧붙인다
    epochRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    const initial: Message = {
      role: 'ai',
      text: city
        ? `안녕하세요. **${city}** 여행을 준비하고 계시는군요.\n맛집, 관광지, 교통 팁까지 무엇이든 물어보세요.`
        : '안녕하세요. 여행지를 먼저 선택해 주세요.\n도시가 정해지면 맞춤 일정과 실용적인 팁을 바로 안내해 드릴 수 있습니다.',
      timestamp: nowHHMM(),
    };
    setMessages([initial]);
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify({ city, messages: [initial] }));
    } catch { /* 무시 */ }
  }

  function cancel() {
    // abort만 보내고 정리는 각 작업의 finally에 맡긴다 — 여기서 loading을 풀면
    // 생성이 아직 마무리 중인데 입력이 열려 동시 요청이 끼어들 수 있다
    abortRef.current?.abort();
  }

  // 생성 확인 카드의 [생성] 클릭 시 — generate action으로 전체 일정 자동생성 실행
  async function runGenerate(generate: GenerateAction) {
    if (loading) return;
    const targetCity = generate.city || city;
    if (dayPlans.length === 0) return;

    // AI가 추출한 날짜별 도시를 스토어에 반영 (다도시 일정)
    const merged = { ...dayCities, ...(generate.day_cities ?? {}) };
    if (generate.day_cities && Object.keys(generate.day_cities).length > 0) setDayCities(merged);

    const regenDates = generate.regenerate_dates ?? [];
    const isRegen = regenDates.length > 0;

    // 취소(X 버튼)·reset이 생성도 실제로 멈추게 — 신호 없이는 UI만 풀리고 백그라운드 추가가 계속된다
    const controller = new AbortController();
    abortRef.current = controller;
    const epoch = epochRef.current;

    setLoading(true);
    setAiBusy(true);
    setMessages((prev) => [
      ...prev,
      {
        role: 'ai',
        text: isRegen
          // 단일 날짜 재생성이면 상대 라벨(첫날·마지막날)로, 여러 날이면 개수로 안내
          ? (regenDates.length === 1
              ? `${relativeDayLabel(regenDates[0], dayPlans.map((d) => d.date))} 일정을 다시 짜고 있어요...`
              : `${regenDates.length}개 날짜를 비우고 다시 짜고 있어요...`)
          : `**${targetCity}** ${dayPlans.length}일 일정을 생성하고 있어요...`,
        timestamp: nowHHMM(),
        isPending: true,
      },
    ]);
    const updateLast = (t: string, progress?: { current: number; total: number }) => {
      if (epochRef.current !== epoch) return; // reset됨 — 새 대화를 덧칠하지 않는다
      setMessages((prev) => prev.map((m, idx) => (idx === prev.length - 1 ? { ...m, text: t, progress } : m)));
    };
    try {
      const { totalAdded, totalFailed, budgetEstimate } = await runFullGenerate(
        targetCity, dayPlans, mergeStyles(travelStyle, generate.style), merged,
        addPlaceToDayPlan, reorderDayPlan, hotelName, updateLast, generate.must_visit, regenDates,
        arrivalTime, departureTime, controller.signal, budget,
      );
      if (epochRef.current !== epoch) return;
      const resultText = controller.signal.aborted
        ? (totalAdded > 0
            ? `자동생성을 중단했어요. 지금까지 추가한 ${totalAdded}개 장소는 일정에 남아 있어요.`
            : '자동생성을 중단했어요.')
        : totalAdded === 0
          ? '장소 정보를 가져오지 못했어요. 다시 시도해 주세요.'
          : totalFailed > 0
            ? `${totalAdded}개 장소를 일정에 추가했어요. (${totalFailed}개는 찾을 수 없어 건너뛰었어요)`
            : `${totalAdded}개 장소를 날짜별로 배치하고 동선까지 정렬했어요. 일정 패널에서 확인해보세요!`;
      const budgetNote = totalAdded > 0 && budget ? budgetSummary(budgetEstimate, budget) : '';
      setMessages((prev) => prev.map((m, idx) => (idx === prev.length - 1 ? { ...m, text: resultText + budgetNote, isPending: false, progress: undefined } : m)));
    } catch {
      if (epochRef.current !== epoch) return;
      // 첫 generate 요청 자체가 abort로 끊긴 경우 — 실패가 아닌 중단으로 안내
      const text = controller.signal.aborted
        ? '자동생성을 중단했어요.'
        : '일정 자동생성에 실패했어요. 잠시 후 다시 시도해 주세요.';
      setMessages((prev) =>
        prev.map((m, idx) => (idx === prev.length - 1
          ? { ...m, text, isError: !controller.signal.aborted, isPending: false, progress: undefined }
          : m)),
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setAiBusy(false);
      setLoading(false);
    }
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const detectedCity = detectCityInText(trimmed, cityKeywords);
    const userMsg: Message = {
      role: 'user',
      text: trimmed,
      timestamp: nowHHMM(),
      ...(detectedCity ? { context: { city: detectedCity } } : {}),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    streamingTextRef.current = '';

    // 자동생성·다도시 의도 분류는 ai-server Agent의 generate_full_itinerary tool이 담당한다.
    // (정규식 하드코딩 분기 제거 — LLM이 대화 문맥으로 판단 후 generate action 반환 → 확인 카드 → runGenerate)

    const controller = new AbortController();
    abortRef.current = controller;
    const epoch = epochRef.current;

    // 첫날엔 현지 도착 시각, 마지막날엔 출국 시각을 붙여 ai-server가 반나절/귀국일을 판단하게 한다.
    // 슬롯(공항·호텔)은 컨텍스트에서 빼지만, 시각 신호로 첫날·마지막날 가용시간은 전달된다.
    const lastIdx = dayPlans.length - 1;
    const dayPlansPayload = dayPlans.map((dp, i) => ({
      date: dp.date,
      places: dp.places.filter((p) => !p.slotType).map((p) => ({
        name: p.name,
        lat: p.location?.lat,
        lng: p.location?.lng,
      })),
      ...(i === 0 && arrivalTime ? { arrival_time: arrivalTime } : {}),
      ...(i === lastIdx && lastIdx > 0 && departureTime ? { departure_time: departureTime } : {}),
    }));

    const historyPayload = [...messages.slice(1), userMsg].slice(-20).map((m) => ({
      role: m.role,
      // 긴 AI 답변은 앞쪽만 — 맥락은 대부분 앞부분(추천 장소·결정 사항)에 있다
      text: m.text.slice(0, HISTORY_TEXT_MAX),
      ...(m.context?.city ? { context: { city: m.context.city } } : {}),
    }));

    // 여행 스타일은 질문에 붙이지 않고 따로 보낸다 — 붙이면 '날씨 어때?'도 추천 요청처럼 읽혔다
    const message = trimmed.slice(0, MESSAGE_MAX);

    const nearbyCategory = detectNearbyCategory(trimmed);
    let nearbyPlaces: { name: string; formatted_address: string; rating?: number; user_ratings_total?: number; price_level?: number }[] = [];
    if (nearbyCategory) {
      // 일정 장소 중심 → 지도 현재 위치 순으로 fallback — 장소가 없어도 도시 중심 기준 nearby 검색
      const center = calcCenterCoord(dayPlans) ?? currentLatLng;
      if (center) {
        try {
          const nearbyRes = await nestApi.post<{ place_id: string; name: string; formatted_address: string; rating?: number; user_ratings_total?: number; price_level?: number }[]>(
            '/place-search/nearby',
            { lat: center.lat, lng: center.lng, category: nearbyCategory },
          );
          nearbyPlaces = (nearbyRes.data ?? []).map(({ name, formatted_address, rating, user_ratings_total, price_level }) => ({
            name, formatted_address, rating, user_ratings_total, price_level,
          }));
        } catch { /* nearby 실패 시 AI 학습 데이터로 fallback */ }
      }
    }

    const nestUrl = process.env.NEXT_PUBLIC_NEST_URL ?? 'http://localhost:3001';
    const center = calcCenterCoord(dayPlans) ?? currentLatLng;
    const thinkingStepsRef: ThinkingStep[] = [];
    const thinkingStartedAt = Date.now();

    try {
      const res = await fetch(`${nestUrl}/api/ai/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          ...(travelStyle ? { travel_style: travelStyle.slice(0, STYLE_MAX) } : {}),
          city,
          day_plans: dayPlansPayload,
          history: historyPayload,
          ...(nearbyPlaces.length > 0 ? { nearby_places: nearbyPlaces, nearby_category: nearbyCategory } : {}),
          ...(center ? { center_lat: center.lat, center_lng: center.lng } : {}),
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamingStarted = false;
      // 끝 신호(done·error)를 받았는지 — 못 받고 연결이 닫히면(서버 재시작·중계 실패) 답 없이 멈춘 것처럼 보인다
      let finished = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        // reset 직후 abort 전달 전에 이미 버퍼링된 청크가 한 틱 더 돌 수 있다 — 새 대화를 덧칠하지 않게 차단
        if (epochRef.current !== epoch) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (!raw) continue;

          try {
            const event = JSON.parse(raw) as {
              type: string; text?: string; reply?: string; action?: ChatAction; message?: string;
              step?: number; tool?: string; label?: string; summary?: string; ok?: boolean;
              follow_ups?: string[];
            };

            if (event.type === 'thinking' && event.tool && event.label) {
              const newStep: ThinkingStep = { step: event.step ?? thinkingStepsRef.length + 1, tool: event.tool, label: event.label };
              thinkingStepsRef.push(newStep);
              if (!streamingStarted) {
                streamingStarted = true;
                setMessages((prev) => [...prev, { role: 'ai', text: '', thinkingSteps: [...thinkingStepsRef] }]);
              } else {
                setMessages((prev) =>
                  prev.map((m, idx) => idx === prev.length - 1 ? { ...m, thinkingSteps: [...thinkingStepsRef] } : m)
                );
              }
            } else if (event.type === 'thinking_result') {
              const last = thinkingStepsRef[thinkingStepsRef.length - 1];
              if (last) { last.summary = event.summary; last.ok = event.ok; }
              setMessages((prev) =>
                prev.map((m, idx) => idx === prev.length - 1 ? { ...m, thinkingSteps: [...thinkingStepsRef] } : m)
              );
            } else if (event.type === 'token' && event.text) {
              if (!streamingStarted) {
                streamingStarted = true;
                setMessages((prev) => [...prev, { role: 'ai', text: event.text! }]);
                streamingTextRef.current = event.text;
              } else {
                streamingTextRef.current += event.text;
                const accumulated = streamingTextRef.current;
                setMessages((prev) =>
                  prev.map((m, idx) => idx === prev.length - 1 ? { ...m, text: accumulated } : m)
                );
              }
            } else if (event.type === 'done') {
              finished = true;
              const finalReply = event.reply ?? streamingTextRef.current;
              const rawPlaces = event.action?.places ?? [];
              const actionPlaces = rawPlaces
                .filter((p) => typeof p === 'object' && p !== null)
                .map((p) => p as { name: string; category?: string | null });
              // AI가 follow_ups를 직접 반환하면 우선 사용, 없으면 클라이언트 규칙으로 생성
              const followUps = (event.follow_ups && event.follow_ups.length > 0)
                ? event.follow_ups
                : buildFollowUpChips(finalReply, !!event.action, actionPlaces);
              const ts = nowHHMM();
              const thinkingMs = thinkingStepsRef.length > 0 ? Date.now() - thinkingStartedAt : undefined;
              if (streamingStarted) {
                setMessages((prev) =>
                  prev.map((m, idx) =>
                    idx === prev.length - 1
                      ? { ...m, text: finalReply, action: event.action, followUps, timestamp: ts, thinkingMs }
                      : m
                  )
                );
              } else {
                streamingStarted = true;
                setMessages((prev) => [
                  ...prev,
                  { role: 'ai', text: finalReply, action: event.action, followUps, timestamp: ts, thinkingMs },
                ]);
              }
            } else if (event.type === 'error') {
              finished = true;
              const errMsg: Message = { role: 'ai', text: event.message ?? '응답 중 오류가 발생했어요.', isError: true };
              if (streamingStarted) {
                setMessages((prev) => prev.map((m, idx) => idx === prev.length - 1 ? { ...m, ...errMsg } : m));
              } else {
                streamingStarted = true;
                setMessages((prev) => [...prev, errMsg]);
              }
            }
          } catch { /* 잘못된 SSE 이벤트 무시 */ }
        }
      }
      // reset으로 끊은 경우는 아래 catch가 걸러낸다 — 그 밖의 빈 종료는 실패 안내로 돌린다
      if (!finished) throw new Error('stream ended without done');
    } catch (err) {
      // reset으로 끊긴 경우 — 초기화된 새 대화(인사말)에 취소 표시·에러를 덧붙이지 않는다
      if (epochRef.current !== epoch) return;
      if (err instanceof Error && err.name === 'AbortError') {
        // 취소 시 부분 텍스트에 취소 표시 추가
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'ai' && last.text && !last.isError) {
            return prev.map((m, idx) =>
              idx === prev.length - 1 ? { ...m, text: m.text + '\n*(응답이 취소되었어요)*', isError: true } : m
            );
          }
          return prev;
        });
      } else {
        setMessages((prev) => [...prev, {
          role: 'ai',
          text: '일시적으로 응답하지 못했어요. 잠시 후 다시 시도해 주세요.',
          isError: true,
        }]);
      }
    } finally {
      setLoading(false);
      // reset·새 요청이 이미 교체한 컨트롤러를 지우지 않게 — 내 것일 때만 정리
      if (abortRef.current === controller) abortRef.current = null;
      streamingTextRef.current = '';
    }
  }

  return { messages, setMessages, loading, travelStyle, sendMessage, reset, cancel, runGenerate };
}
