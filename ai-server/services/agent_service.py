"""Agent loop — LLM이 tool을 호출하면 실행 후 결과를 다시 LLM에 전달.

흐름:
1. 사용자 메시지 + 시스템 프롬프트 + tool 목록을 LLM에 전달
2. LLM이 tool_calls를 반환하면 각 tool 실행 → ToolMessage로 결과 전달 → 다시 LLM 호출
3. tool_calls가 없으면 최종 답변 → 토큰 단위 스트리밍
4. 최대 settings.agent_max_steps step까지 반복

SSE 이벤트:
- thinking: {step, tool, label} — tool 호출 시작
- thinking_result: {step, summary, ok} — tool 결과 요약
- token: {text} — 최종 답변 토큰
- done: {reply, action?} — 응답 완료
- error: {message}
"""
import asyncio
import json
import logging
import time
from datetime import date
from typing import AsyncGenerator

from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from config import settings
from core.llm_errors import user_message
from core.models import ChatRequest
from services.agent_prompt import (
    AGENT_SYSTEM_PROMPT,
    _REPLY_TONE_NUDGE,
    _build_user_context,
    _split_history,
    _summarize_old_history,
)
from services.agent_reply import (
    _answer_basis,
    _build_action,
    _force_plain_reply,
    _force_propose,
    _generate_follow_ups,
    _mentions_button,
    _note_edit_not_applied,
    _promises_edit,
    _strip_button_promise,
    _to_reply_messages,
)
from services.chat_service import _build_history_messages, _extract_conversation_city
from services.agent_prefetch import Prefetcher, await_or_execute, predict_tool_calls
from services.agent_trace import AgentTrace
from services.tools import TOOL_EXECUTORS, TOOL_LABELS, TOOL_SCHEMAS, TOOLS_BY_NAME

logger = logging.getLogger(__name__)


def _calc_center_coord(req: ChatRequest) -> tuple[float | None, float | None]:
    """클라이언트가 보낸 center_lat/lng를 그대로 반환 — tool 컨텍스트에 주입."""
    return (req.center_lat, req.center_lng)


# tool 실행 시 LLM 인자에 없으면 채워 넣는 컨텍스트 키 — 미리 실행도 같은 규칙으로 주입한다
_CONTEXT_KEYS = ("city", "city_name", "center_lat", "center_lng", "_day_plans")


def _inject_context(args: dict, tool_context: dict) -> dict:
    """LLM 인자 + 컨텍스트(인자가 우선)."""
    injected = {**args}
    for ctx_key in _CONTEXT_KEYS:
        if ctx_key not in injected and ctx_key in tool_context:
            injected[ctx_key] = tool_context[ctx_key]
    return injected


def _format_tools_for_gemini() -> list:
    """OpenAI function schema → bind_tools가 받는 형식으로 래핑."""
    return [{"type": "function", "function": schema} for schema in TOOL_SCHEMAS]


def _summarize_tool_result(tool_name: str, result: dict) -> tuple[str, bool]:
    """thinking_result SSE에 보낼 짧은 요약 + 성공 여부 — tool별 요약은 각 tool 모듈(ToolSpec.summarize)이 맡는다."""
    if "error" in result:
        return result["error"], False
    spec = TOOLS_BY_NAME.get(tool_name)
    return spec.summarize(result) if spec else ("완료", True)


def _sse(event_type: str, **fields) -> str:
    """SSE event 한 줄 문자열 생성."""
    payload = {"type": event_type, **fields}
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


async def agent_stream(req: ChatRequest) -> AsyncGenerator[str, None]:
    """Agent loop를 SSE 스트림으로 노출."""
    conversation_city = _extract_conversation_city(req.history)
    logger.info(
        "agent 요청 — city:%s conv_city:%s history:%d턴 nearby:%d",
        req.city, conversation_city or "없음", len(req.history), len(req.nearby_places),
    )
    # 턴 기록 — tool 궤적·실패 신호·모델별 토큰. 아래 LLM 3개에 callbacks로 붙여 사용량을 모은다
    trace = AgentTrace(req.message, conversation_city or req.city, len(req.history), len(req.day_plans))

    # 하이브리드 — tool 호출(JSON 생성)은 가장 싼 tool 판단 모델, 사용자가 읽는 최종 답변만 상위 답변 모델
    # step마다 부르는 tool 판단에는 답변 모델을 쓰지 않아 비용·지연 영향 최소 (모델은 config.py)
    # max_retries=0 — 타임아웃 시 즉시 실패, LangChain 자동 retry 비활성화
    # thinking_level — tool 판단 모델이 Gemini 3이라 temperature·thinking_budget 대신 추론 깊이만 낮게 묶는다
    tool_llm = ChatGoogleGenerativeAI(
        model=settings.agent_tool_model,
        google_api_key=settings.gemini_api_key,
        request_timeout=settings.llm_timeout_chat,
        max_retries=0,
        callbacks=[trace.usage],
        thinking_level=settings.agent_tool_thinking_level,
    )
    # 답변은 사용자가 읽는 문장 — Gemini 3 모델이라 temperature 없이 모델 기본 샘플링을 쓴다
    reply_llm = ChatGoogleGenerativeAI(
        model=settings.agent_reply_model,
        google_api_key=settings.gemini_api_key,
        request_timeout=settings.llm_timeout_chat,
        max_retries=0,
        callbacks=[trace.usage],
        thinking_level=settings.agent_reply_thinking_level,
    )
    # 버튼 누락 보정 전용 — Lite가 propose를 빠뜨렸을 때만 상위 모델로 한 번 더 강제한다.
    # 정상 tool 판단(Lite)보다 판단력이 높아 누락된 propose를 더 확실히 끌어낸다
    force_llm = ChatGoogleGenerativeAI(
        model=settings.agent_force_propose_model,
        google_api_key=settings.gemini_api_key,
        request_timeout=settings.llm_timeout_chat,
        max_retries=0,
        callbacks=[trace.usage],
        thinking_level=settings.agent_force_propose_thinking_level,
    )
    tools_payload = _format_tools_for_gemini()
    llm_with_tools = tool_llm.bind_tools(tools_payload)
    force_llm_with_tools = force_llm.bind_tools(tools_payload)
    # reply_llm에는 tool을 붙이지 않는다 — tool 왕복을 _to_reply_messages가 텍스트로 바꿔 넘기므로
    # functionResponse가 없어 tool 정의 없이도 400이 나지 않는다 (입력 토큰 절약)

    # tool 실행 시 주입할 컨텍스트 (좌표·도시명·일정)
    # _day_plans는 evaluate_day_balance·get_trip_context가 사용 — 외부 호출 없이 분석
    center_lat, center_lng = _calc_center_coord(req)
    tool_context = {
        "city": conversation_city or req.city,
        "city_name": conversation_city or req.city,
        "center_lat": center_lat,
        "center_lng": center_lng,
        "_day_plans": req.day_plans,
    }

    # 질문만 봐도 확실한 조회(날씨·카테고리 검색)는 LLM 판단(대화 요약 포함)과 동시에 미리 시작한다.
    # LLM이 같은 호출을 하면 결과를 바로 쓰고, 안 쓰이면 턴 종료 시 취소한다 (services/agent_prefetch.py)
    prefetcher = Prefetcher()

    def settle_prefetch() -> None:
        # 쓰이지 않은 미리 실행을 취소하고 헛짚기를 기록한다 — trace.finish 뒤의 flag는 저장되지 않아 그 전에 부른다
        if prefetcher.close():
            trace.flag("prefetch_miss")

    prefetcher.start(
        predict_tool_calls(req.message, req.day_plans, center_lat, center_lng, date.today()),
        TOOL_EXECUTORS,
        _inject_context({}, tool_context),
    )

    # history 분할 — 오래된 턴은 요약(4턴 단위로 캐시), 최근 턴은 그대로 messages에 추가
    old_history, recent_history = _split_history(req.history)

    history_summary = ""
    if old_history:
        history_summary = await _summarize_old_history(old_history, tool_llm)
        if history_summary:
            logger.info("history 요약 — old:%d턴 → %d자", len(old_history), len(history_summary))
        else:
            # 요약 실패 시 오래된 턴 중 마지막 2개를 recent에 합산 — 컨텍스트 완전 소실 방지
            logger.info("history 요약 실패 — old 마지막 2턴을 recent에 포함")
            trace.flag("history_summary_failed")
            recent_history = old_history[-2:] + recent_history

    # 초기 메시지 — system + 사용자 컨텍스트(요약된 옛 history 포함) + 최근 history + 현재 user
    # 요약을 SystemMessage로 두면 래퍼가 시스템 지시에 합쳐 대화마다 앞부분이 달라진다 —
    # 시스템 지시·tool 정의를 모든 요청에서 똑같이 둬야 Gemini의 앞부분 캐시가 걸린다
    user_context = _build_user_context(req, conversation_city)
    if history_summary:
        user_context += f"\n이전 대화 요약 (오래된 {len(old_history)}턴): {history_summary}\n"
    messages: list = [
        SystemMessage(content=AGENT_SYSTEM_PROMPT),
        HumanMessage(content=user_context),
    ]
    messages.extend(_build_history_messages(recent_history))
    messages.append(HumanMessage(content=f"질문: {req.message}"))

    proposals: list[dict] = []  # propose_* tool 결과 누적
    # tool 결과 캐시 — 같은 인자로 같은 tool을 반복 호출할 때 Gemini/외부 API 재호출 차단
    # key: (tool_name, json.dumps(sorted_args)) — args 순서 무관하게 동일 인자 인식
    tool_cache: dict[tuple[str, str], dict] = {}
    started_at = time.monotonic()
    follow_task: asyncio.Task[list[str]] | None = None

    try:
        for step in range(1, settings.agent_max_steps + 1):
            # tool 판단 단계 — tool_calls 여부만 결정한다. 토큰은 사용자에게 흘리지 않는다.
            # (섞어 보내는 텍스트는 버리고, 최종 답변은 아래 답변 모델 스트리밍으로 일원화)
            response = await llm_with_tools.ainvoke(messages)
            tool_calls = getattr(response, "tool_calls", None) or []

            if not tool_calls:
                # 최종 답변 — 답변 모델로 다시 호출해 사용자가 읽는 문장을 생성·스트리밍한다.
                # tool 결과는 이미 messages에 누적돼 있으므로 답변 모델은 답변 텍스트만 만든다.
                # 답변 단계 전용 톤 지시 — system 프롬프트의 톤 규칙은 대화 맨 앞 1회뿐이라,
                # tool 왕복이 길어지면 답변 모델이 톤을 잃고 JSON 결과를 무미건조하게 요약한다.
                # 답변 직전에 짧은 SystemMessage로 톤·구성을 다시 못박아 단조로움을 막는다.
                reply_messages = _to_reply_messages(messages) + [_REPLY_TONE_NUDGE]
                # 후속 질문은 답변 스트리밍과 동시에 만든다 — 답변이 끝난 뒤 따로 부르면 버튼이 1~3초 늦게 뜬다
                follow_task = asyncio.create_task(
                    _generate_follow_ups(req.message, _answer_basis(messages), tool_llm)
                )
                final_tokens: list[str] = []
                async for chunk in reply_llm.astream(reply_messages):
                    token = chunk.text
                    if token:
                        final_tokens.append(token)
                        yield _sse("token", text=token)

                final_text = "".join(final_tokens).strip()
                # 답변 스트림이 비는 드문 경우 — 빈 응답 대신 답변만 한 번 더 받아낸다
                if not final_text:
                    logger.info("답변 토큰 없음 — 답변 강제 재생성")
                    trace.flag("forced_plain_reply")
                    final_text = await _force_plain_reply(reply_messages, reply_llm)

                action = _build_action(proposals, city=conversation_city or req.city)

                # 일관성 보정 — 답변은 [적용]·[생성] 버튼을 약속했는데 정작 action이 없으면
                # (tool 판단 모델이 propose를 빠뜨렸거나, propose는 했지만 빈 places로 _build_action이 None)
                # tool 단계를 한 번 더 강제해 누락된 proposal을 채운다 (판단·답변 모델 분리로 생기는 불일치)
                # "제외해 드릴게요"처럼 버튼이라는 말 없이 변경을 약속한 답변도 같은 보정 대상이다
                promised = _mentions_button(final_text) or _promises_edit(final_text)
                if action is None and promised:
                    logger.info("propose 누락 감지 — 보정 모델로 강제 재호출")
                    trace.flag("force_propose")
                    forced = await _force_propose(messages, force_llm_with_tools, tool_context)
                    if forced:
                        proposals = forced
                        action = _build_action(proposals, city=conversation_city or req.city)

                # 보정까지 했는데도 action이 없으면 — 버튼을 약속한 문구가 거짓이 된다.
                # 없는 버튼을 누르라고 안내하면 사용자가 혼란스러우므로 약속 문구를 답변에서 걷어낸다.
                if action is None and _mentions_button(final_text):
                    logger.warning("버튼 약속했으나 action 생성 실패 — 약속 문구 제거")
                    trace.flag("button_promise_stripped")
                    final_text = _strip_button_promise(final_text)
                elif action is None and promised:
                    logger.warning("변경 약속했으나 action 생성 실패 — 직접 수정 안내 추가")
                    trace.flag("edit_promise_unfulfilled")
                    final_text = _note_edit_not_applied(final_text)
                # 후속 질문 — 스트리밍 동안 이미 끝났을 가능성이 높다 (실패하면 빈 리스트 → 클라이언트 규칙 칩)
                follow_ups = await follow_task

                ms = int((time.monotonic() - started_at) * 1000)
                logger.info("agent 완료 — steps:%d llm:%dms proposals:%d", step - 1, ms, len(proposals))
                settle_prefetch()
                trace.finish("done", reply=final_text, has_action=action is not None)
                yield _sse(
                    "done",
                    reply=final_text,
                    action=action.model_dump() if action else None,
                    follow_ups=follow_ups,
                )
                return

            # tool_calls 처리 — assistant 메시지부터 messages에 추가
            messages.append(response)

            # 1) 사전 처리: 시작 thinking 이벤트 송출, 캐시 히트와 실행 대상 분리
            # 호출 순서를 보존해야 ToolMessage 순서가 LLM 기대와 일치
            pending: list[dict] = []  # 실제 executor 실행할 항목
            cache_hits: dict[int, dict] = {}  # idx → result (캐시 히트)
            for idx, call in enumerate(tool_calls):
                name = call.get("name", "")
                args = call.get("args", {}) or {}
                call_id = call.get("id", "")
                label = TOOL_LABELS.get(name, name)
                yield _sse("thinking", step=step, tool=name, label=label)

                executor = TOOL_EXECUTORS.get(name)
                if executor is None:
                    trace.tool_call(step, name, args, ok=False, error="unknown_tool")
                    yield _sse("thinking_result", step=step, summary="지원하지 않는 tool", ok=False)
                    messages.append(ToolMessage(content="error: unknown tool", tool_call_id=call_id))
                    continue

                injected = _inject_context(args, tool_context)

                cache_key = (name, json.dumps(args, sort_keys=True, ensure_ascii=False))
                cacheable = name not in ("propose_add_places", "propose_replace_places")
                if cacheable and cache_key in tool_cache:
                    cache_hits[idx] = tool_cache[cache_key]
                    continue

                # 미리 실행한 같은 호출이 있으면 그 결과를 기다린다 (실패였으면 그때 정상 실행)
                prefetched = prefetcher.take(name, args)
                if prefetched is not None:
                    trace.flag("prefetch_hit")
                    run = await_or_execute(prefetched, executor, injected)
                else:
                    run = executor(**injected)
                pending.append({
                    "idx": idx, "name": name, "call_id": call_id, "run": run,
                    "cache_key": cache_key, "cacheable": cacheable,
                })

            # 2) pending tool들을 병렬 실행 — asyncio.gather로 동시 await
            # return_exceptions=True로 한 tool 실패가 전체를 중단시키지 않게 함
            if pending:
                results_raw = await asyncio.gather(
                    *(p["run"] for p in pending),
                    return_exceptions=True,
                )
            else:
                results_raw = []

            # 3) 결과 처리: 원래 tool_calls 순서대로 ToolMessage append + SSE 송출
            # idx → (name, call_id, result_or_exc) 매핑 만들기
            executed: dict[int, tuple[str, str, object]] = {}
            for p, raw_result in zip(pending, results_raw):
                executed[p["idx"]] = (p["name"], p["call_id"], raw_result)
                if not isinstance(raw_result, Exception) and p["cacheable"]:
                    tool_cache[p["cache_key"]] = raw_result

            for idx, call in enumerate(tool_calls):
                name = call.get("name", "")
                call_id = call.get("id", "")
                if TOOL_EXECUTORS.get(name) is None:
                    continue  # 위에서 이미 unknown tool 처리됨

                if idx in cache_hits:
                    result = cache_hits[idx]
                    summary, ok = _summarize_tool_result(name, result)
                    trace.tool_call(step, name, call.get("args") or {}, summary=summary, ok=ok, cached=True)
                    yield _sse("thinking_result", step=step, summary=f"{summary} (캐시)", ok=ok)
                    messages.append(ToolMessage(
                        content=json.dumps(result, ensure_ascii=False),
                        tool_call_id=call_id,
                    ))
                    continue

                if idx not in executed:
                    continue
                _, _, raw_result = executed[idx]
                if isinstance(raw_result, Exception):
                    logger.warning("tool 실행 실패 — name:%s error:%s", name, type(raw_result).__name__)
                    trace.tool_call(step, name, call.get("args") or {}, ok=False, error=type(raw_result).__name__)
                    yield _sse("thinking_result", step=step, summary="실행 실패", ok=False)
                    messages.append(ToolMessage(
                        content=f"error: {type(raw_result).__name__}",
                        tool_call_id=call_id,
                    ))
                    continue

                result = raw_result  # dict
                summary, ok = _summarize_tool_result(name, result)
                trace.tool_call(step, name, call.get("args") or {}, summary=summary, ok=ok)
                yield _sse("thinking_result", step=step, summary=summary, ok=ok)

                # 버튼이 되는 제안은 결과의 proposal_type으로 알아본다 — tool 이름을 여기 나열하면
                # 제안 tool을 더할 때마다 agent loop를 고쳐야 한다(tools/__init__ 계약)
                if result.get("proposal_type"):
                    proposals.append(result)

                messages.append(ToolMessage(
                    content=json.dumps(result, ensure_ascii=False),
                    tool_call_id=call_id,
                ))

        # max_steps 초과 — 마지막 응답이라도 만들어 반환
        logger.warning("agent max_steps(%d) 도달 — 종료", settings.agent_max_steps)
        trace.flag("max_steps")
        settle_prefetch()
        trace.finish("max_steps")
        yield _sse(
            "done",
            reply="여러 단계를 시도했지만 명확한 답을 만들지 못했어요. 질문을 좀 더 구체적으로 다시 해주세요.",
            action=None,
        )

    except Exception as e:
        # 본문까지 로깅 — 크레딧 소진·할당량 등 사유를 즉시 식별하기 위함
        logger.error("agent loop 실패 — error_type:%s detail:%s", type(e).__name__, e)
        settle_prefetch()
        trace.finish("error", error_type=type(e).__name__)
        yield _sse("error", message=user_message(e))
    finally:
        # 클라이언트가 끊은 경우까지 남은 미리 실행을 취소한다 (이미 정리됐으면 아무 일도 없다)
        settle_prefetch()
        # 중간에 끊기면 아무도 결과를 안 받는 후속 질문 호출을 멈춘다 (과금·자원 낭비 방지)
        if follow_task is not None and not follow_task.done():
            follow_task.cancel()
        # 클라이언트가 중간에 끊으면(GeneratorExit) 위 분기를 못 탄다 — 그래도 한 건은 남긴다
        if not trace.finished:
            trace.finish("aborted")
