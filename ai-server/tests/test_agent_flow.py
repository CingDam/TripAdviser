"""챗봇 Agent 한 턴 흐름 — 가짜 LLM으로 tool 왕복부터 답변 스트리밍까지 끝까지 돌린다

LLM 응답 품질은 보지 않는다. 대신 2026-12-03 장애처럼 흐름이 통째로 깨지는 것을 막는다:
tool 호출 → 결과 → 답변 스트리밍 → done 순서, 답변 모델이 받는 입력 형태, 대화 요약의 위치·캐시.
"""
import json
from collections.abc import AsyncIterator
from unittest.mock import AsyncMock, patch

import pytest
from langchain_core.messages import (
    AIMessage,
    AIMessageChunk,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)

from config import settings
from core.models import ChatHistory, ChatRequest
from services import agent_prompt, agent_service
from services.agent_prompt import _split_history, _summarize_old_history

SEARCH_RESULT = {"places": [{"name": "센겐 신사"}]}
REPLY_PIECES = ["센겐 신사는 ", "아침에 조용해요."]
FOLLOW_UPS_RAW = "근처 맛집은?\n교통편 알려줘"
SUMMARY_TEXT = "사용자는 시즈오카 신사를 좋아한다."


class FakeLLM:
    """ChatGoogleGenerativeAI 대역 — 정해 둔 응답을 돌려주고 받은 메시지를 기록한다.

    tool 판단 모델은 대화 요약·후속 질문에도 쓰이므로, 요청 내용으로 어떤 호출인지 구분한다.
    """

    def __init__(self, tool_steps: list[AIMessage] | None = None) -> None:
        self.tool_steps = list(tool_steps or [])
        self.tools_bound = False
        self.init_kwargs: dict[str, object] = {}
        self.calls: list[list[BaseMessage]] = []

    def bind_tools(self, _tools: list[dict]) -> "FakeLLM":
        self.tools_bound = True
        return self

    async def ainvoke(self, messages: list[BaseMessage]) -> AIMessage:
        # 복사해서 기록 — agent는 같은 list에 tool 결과를 계속 덧붙인다
        self.calls.append(list(messages))
        text = "\n".join(m.text for m in messages)
        if "후속 질문" in text:
            return AIMessage(content=FOLLOW_UPS_RAW)
        if "요약해줘" in text:
            return AIMessage(content=SUMMARY_TEXT)
        return self.tool_steps.pop(0)

    async def astream(self, messages: list[BaseMessage]) -> AsyncIterator[AIMessageChunk]:
        self.calls.append(list(messages))
        for piece in REPLY_PIECES:
            yield AIMessageChunk(content=piece)


@pytest.fixture(autouse=True)
def clear_summary_cache():
    agent_prompt._summary_cache.clear()
    yield
    agent_prompt._summary_cache.clear()


# 버튼 보정 모델이 tool 판단 모델과 같은 이름일 수 있다 — 대역이 이름으로 겹치지 않게 시험용 이름을 쓴다
FORCE_MODEL = "force-propose-under-test"


def _history(turns: int) -> list[ChatHistory]:
    return [ChatHistory(role="user" if i % 2 == 0 else "ai", text=f"턴{i}") for i in range(turns)]


async def _run_turn(history: list[ChatHistory] | None = None) -> tuple[list[dict], dict[str, FakeLLM]]:
    """search_places를 한 번 부르고 답하는 한 턴을 돌려 SSE 이벤트와 모델별 대역을 돌려준다"""
    tool_llm = FakeLLM(tool_steps=[
        AIMessage(content="", tool_calls=[
            {"name": "search_places", "args": {"category": "관광지"}, "id": "call-1"},
        ]),
        AIMessage(content=""),  # tool 없음 → 최종 답변 단계로
    ])
    llms = {
        settings.agent_tool_model: tool_llm,
        settings.agent_reply_model: FakeLLM(),
        FORCE_MODEL: FakeLLM(),
    }

    def make_llm(**kwargs: object) -> FakeLLM:
        llm = llms[str(kwargs["model"])]
        llm.init_kwargs = kwargs
        return llm

    req = ChatRequest(message="시즈오카 관광지 추천해줘", city="시즈오카", history=history or [])
    with patch.object(agent_service, "ChatGoogleGenerativeAI", side_effect=make_llm), \
         patch.object(settings, "agent_force_propose_model", FORCE_MODEL), \
         patch.dict(agent_service.TOOL_EXECUTORS, {"search_places": AsyncMock(return_value=SEARCH_RESULT)}), \
         patch("services.agent_trace._save", new=AsyncMock()):
        events = [
            json.loads(line.removeprefix("data: "))
            async for line in agent_service.agent_stream(req)
        ]
    return events, llms


# ── 한 턴 흐름 ───────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_tool_turn_streams_reply_then_done():
    """tool 호출 → 결과 → 답변 토큰 → done 순서로 끝까지 간다 (정상 경로)"""
    events, _ = await _run_turn()
    assert [e["type"] for e in events] == ["thinking", "thinking_result", "token", "token", "done"]
    assert events[-1]["reply"] == "".join(REPLY_PIECES)


@pytest.mark.asyncio
async def test_done_carries_follow_ups_generated_alongside_reply():
    """후속 질문은 답변과 동시에 만들어 done에 함께 실린다"""
    events, _ = await _run_turn()
    assert events[-1]["follow_ups"] == FOLLOW_UPS_RAW.splitlines()


@pytest.mark.asyncio
async def test_reply_model_gets_tool_results_as_text_without_tools():
    """답변 모델에는 tool 왕복 대신 결과 텍스트만 — tool 정의도 붙이지 않는다(토큰 절약·서명 의존 제거)"""
    _, llms = await _run_turn()
    reply_llm = llms[settings.agent_reply_model]
    [reply_input] = reply_llm.calls

    assert reply_llm.tools_bound is False
    assert not any(isinstance(m, ToolMessage) for m in reply_input)
    assert not any(isinstance(m, AIMessage) and m.tool_calls for m in reply_input)
    assert any(isinstance(m, HumanMessage) and "센겐 신사" in m.text for m in reply_input)


@pytest.mark.asyncio
async def test_reply_model_thinking_is_capped_low():
    """답변 모델 추론은 low로 묶는다 — 기본값은 짧은 질문에도 13초 생각·출력 3,700토큰(지연·비용)"""
    _, llms = await _run_turn()
    assert llms[settings.agent_reply_model].init_kwargs.get("thinking_level") == "low"


@pytest.mark.asyncio
async def test_history_summary_goes_into_user_context_not_system():
    """대화 요약은 사용자 컨텍스트에 — SystemMessage로 두면 시스템 지시가 대화마다 달라져 캐시가 깨진다"""
    _, llms = await _run_turn(history=_history(10))
    tool_step_input = next(c for c in llms[settings.agent_tool_model].calls if "질문: " in c[-1].text)

    systems = [m for m in tool_step_input if isinstance(m, SystemMessage)]
    assert len(systems) == 1
    assert SUMMARY_TEXT not in systems[0].text
    assert any(isinstance(m, HumanMessage) and SUMMARY_TEXT in m.text for m in tool_step_input)


# ── 대화 나누기 ───────────────────────────────────────────────────────────────

@pytest.mark.parametrize(("turns", "old", "recent"), [
    (6, 0, 6),    # 최근 6턴 이하 — 요약 없음
    (9, 0, 9),    # 옛 턴 3개는 요약 단위(4)에 못 미쳐 최근 쪽에 붙는다
    (10, 4, 6),   # 옛 턴 4개 — 첫 요약 구간
    (13, 4, 9),   # 같은 요약 구간 유지 — 캐시로 재사용된다
    (14, 8, 6),   # 다음 요약 구간
])
def test_split_history_moves_boundary_in_chunks(turns: int, old: int, recent: int):
    old_turns, recent_turns = _split_history(_history(turns))
    assert (len(old_turns), len(recent_turns)) == (old, recent)


# ── 요약 캐시 ────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_same_old_turns_are_summarized_once():
    """같은 구간은 두 번째부터 LLM을 부르지 않는다 — 첫 응답 지연의 원인이던 매 턴 재요약 방지"""
    llm = AsyncMock()
    llm.ainvoke.return_value = AIMessage(content=SUMMARY_TEXT)
    old = _history(4)

    assert await _summarize_old_history(old, llm) == SUMMARY_TEXT
    assert await _summarize_old_history(old, llm) == SUMMARY_TEXT
    assert llm.ainvoke.await_count == 1


@pytest.mark.asyncio
async def test_failed_summary_is_retried_next_time():
    """실패(빈 요약)는 캐시하지 않는다 — 다음 턴에 다시 시도한다"""
    llm = AsyncMock()
    llm.ainvoke.side_effect = [RuntimeError("timeout"), AIMessage(content=SUMMARY_TEXT)]
    old = _history(4)

    assert await _summarize_old_history(old, llm) == ""
    assert await _summarize_old_history(old, llm) == SUMMARY_TEXT


# ── 여행 스타일은 질문이 아니라 사용자 컨텍스트로 — 질문의 뜻을 바꾸지 않게 ──

def test_여행_스타일은_사용자_컨텍스트에_싣는다():
    req = ChatRequest(message="날씨 어때?", city="시즈오카", travel_style="맛집 위주, 쇼핑 위주")
    ctx = agent_prompt._build_user_context(req, "")
    assert "맛집 위주, 쇼핑 위주" in ctx


def test_여행_스타일이_없으면_컨텍스트에_줄을_넣지_않는다():
    req = ChatRequest(message="날씨 어때?", city="시즈오카")
    assert "여행 스타일" not in agent_prompt._build_user_context(req, "")


# ── 화면 동작 제안 — proposal_type이 있는 tool 결과만 버튼이 된다 ──

@pytest.mark.asyncio
async def test_화면_동작_제안은_done의_app_action으로_나간다():
    from core.models import ChatDayPlan

    tool_llm = FakeLLM(tool_steps=[
        AIMessage(content="", tool_calls=[
            {"name": "propose_app_action", "args": {"action": "sort_day", "date": "2027-01-15"}, "id": "call-1"},
        ]),
        AIMessage(content=""),
    ])
    llms = {settings.agent_tool_model: tool_llm, settings.agent_reply_model: FakeLLM(), FORCE_MODEL: FakeLLM()}
    req = ChatRequest(
        message="2일차 경로 정리해줘", city="오사카",
        day_plans=[ChatDayPlan(date="2027-01-14", places=["오사카 성"]), ChatDayPlan(date="2027-01-15", places=["USJ"])],
    )
    with patch.object(agent_service, "ChatGoogleGenerativeAI", side_effect=lambda **kw: llms[str(kw["model"])]), \
         patch.object(settings, "agent_force_propose_model", FORCE_MODEL), \
         patch("services.agent_trace._save", new=AsyncMock()):
        events = [json.loads(line.removeprefix("data: ")) async for line in agent_service.agent_stream(req)]

    done = events[-1]
    assert done["type"] == "done"
    assert done["action"]["app_action"] == {"type": "sort_day", "date": "2027-01-15"}


@pytest.mark.asyncio
async def test_조회_tool_결과는_버튼이_되지_않는다():
    events, _ = await _run_turn()  # search_places 한 번 → 답변
    assert events[-1]["action"] is None


# ── 버튼 없이 변경을 약속한 답변 ───────────────────────────────────────────────

async def _run_promise_turn(reply_pieces: list[str]) -> tuple[dict, FakeLLM]:
    """tool을 안 부르고 바로 답하는 턴 — 보정 모델도 tool을 안 불러 버튼을 못 만드는 경우"""
    force_llm = FakeLLM(tool_steps=[AIMessage(content="")])
    llms = {
        settings.agent_tool_model: FakeLLM(tool_steps=[AIMessage(content="")]),
        settings.agent_reply_model: FakeLLM(),
        FORCE_MODEL: force_llm,
    }
    req = ChatRequest(message="니조성 빼줘", city="교토")
    with patch.object(agent_service, "ChatGoogleGenerativeAI", side_effect=lambda **kw: llms[str(kw["model"])]), \
         patch.object(settings, "agent_force_propose_model", FORCE_MODEL), \
         patch(f"{__name__}.REPLY_PIECES", reply_pieces), \
         patch("services.agent_trace._save", new=AsyncMock()):
        events = [json.loads(line.removeprefix("data: ")) async for line in agent_service.agent_stream(req)]
    return events[-1], force_llm


@pytest.mark.asyncio
async def test_변경을_약속하고_버튼이_없으면_보정_후_직접_수정_안내를_붙인다():
    # 2026-12-07 평가에서 "제외해 드릴게요"만 하고 버튼 없이 끝난 턴 — 보정 모델을 부르고, 실패하면 안내한다
    done, force_llm = await _run_promise_turn(["첫날 일정에서 **니조성**을 제외해 드릴게요."])
    assert force_llm.calls, "보정 모델을 부르지 않았다"
    assert done["action"] is None
    assert done["reply"].startswith("첫날 일정에서")
    assert "직접 추가하거나 수정해 주세요" in done["reply"]


@pytest.mark.asyncio
async def test_변경_약속이_없는_답변은_보정하지_않는다():
    done, force_llm = await _run_promise_turn(["니조성은 오전에 가면 한산해요."])
    assert not force_llm.calls
    assert "직접 추가하거나 수정해 주세요" not in done["reply"]
