"""챗봇 tool 미리 실행 — LLM 판단과 동시에 돌린 조회를 같은 호출일 때만 쓰는지 고정한다

관심사는 두 가지다: 맞혔을 때 외부 조회가 한 번만 나가는가(지연·비용), 헛짚거나 실패했을 때
LLM이 고른 정상 실행 결과가 그대로 쓰이는가(엉뚱한 날짜의 날씨가 답에 섞이면 안 된다).
"""
import asyncio
import json
from datetime import date, timedelta
from unittest.mock import AsyncMock, patch

import pytest
from langchain_core.messages import AIMessage

from config import settings
from core.models import ChatDayPlan, ChatRequest
from services import agent_service
from services.agent_prefetch import (
    PREFETCHABLE_TOOLS,
    PrefetchCall,
    Prefetcher,
    match_key,
    predict_tool_calls,
)
from services.agent_trace import AgentTrace
from tests.test_agent_flow import FakeLLM

TODAY = date.today()
DAY1 = (TODAY + timedelta(days=1)).isoformat()
DAY2 = (TODAY + timedelta(days=2)).isoformat()
TWO_DAYS = [ChatDayPlan(date=DAY1, places=["센겐 신사"]), ChatDayPlan(date=DAY2, places=["슨푸성"])]
SEOUL = (37.56, 126.97)
# 버튼 보정 모델이 tool 판단 모델과 같은 이름일 수 있다 — 대역이 이름으로 겹치지 않게 시험용 이름을 쓴다
FORCE_MODEL = "force-propose-under-test"


def _weather(d: str) -> dict:
    return {"city": "시즈오카", "date": d, "condition": "맑음", "max_temp_c": 20, "precipitation_probability": 10}


async def _run_turn(
    message: str,
    tool_calls: list[dict],
    executors: dict[str, AsyncMock],
    day_plans: list[ChatDayPlan] | None = None,
) -> tuple[list[dict], AgentTrace]:
    """tool 한 번 → 답변으로 끝나는 한 턴. SSE 이벤트와 그 턴의 trace를 돌려준다"""
    steps = [AIMessage(content="", tool_calls=tool_calls)] if tool_calls else []
    llms = {
        settings.agent_tool_model: FakeLLM(tool_steps=steps + [AIMessage(content="")]),
        settings.agent_reply_model: FakeLLM(),
        FORCE_MODEL: FakeLLM(),
    }
    traces: list[AgentTrace] = []

    def make_trace(*args: object) -> AgentTrace:
        traces.append(AgentTrace(*args))  # type: ignore[arg-type]
        return traces[-1]

    req = ChatRequest(
        message=message, city="시즈오카", day_plans=day_plans or TWO_DAYS,
        center_lat=SEOUL[0], center_lng=SEOUL[1],
    )
    with patch.object(agent_service, "ChatGoogleGenerativeAI", side_effect=lambda **kw: llms[str(kw["model"])]), \
         patch.object(settings, "agent_force_propose_model", FORCE_MODEL), \
         patch.dict(agent_service.TOOL_EXECUTORS, executors), \
         patch.object(agent_service, "AgentTrace", side_effect=make_trace), \
         patch("services.agent_trace._save", new=AsyncMock()):
        events = [json.loads(line.removeprefix("data: ")) async for line in agent_service.agent_stream(req)]
    return events, traces[0]


def _weather_call(d: str) -> dict:
    return {"name": "get_weather", "args": {"date": d}, "id": "call-1"}


# ── 한 턴 흐름 ───────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_matching_call_uses_prefetched_result_once():
    """예측과 같은 호출이면 미리 실행 결과를 쓴다 — 외부 조회는 한 번만 나간다 (정상 경로)"""
    weather = AsyncMock(side_effect=lambda **kw: _weather(kw["date"]))
    events, trace = await _run_turn("1일차 날씨 어때?", [_weather_call(DAY1)], {"get_weather": weather})

    assert weather.await_count == 1
    assert weather.await_args.kwargs["date"] == DAY1
    assert events[-1]["type"] == "done"
    assert "prefetch_hit" in trace.flags and "prefetch_miss" not in trace.flags


@pytest.mark.asyncio
async def test_different_args_fall_back_to_normal_execution():
    """LLM이 다른 날짜로 부르면 미리 실행 결과를 버리고 LLM이 고른 날짜로 정상 실행한다"""
    weather = AsyncMock(side_effect=lambda **kw: _weather(kw["date"]))
    _, trace = await _run_turn("1일차 날씨 어때?", [_weather_call(DAY2)], {"get_weather": weather})

    called_dates = [c.kwargs["date"] for c in weather.await_args_list]
    assert DAY2 in called_dates  # LLM이 고른 날짜가 실제로 실행됐다
    assert trace.tool_calls[0]["args"] == json.dumps({"date": DAY2})
    assert "prefetch_hit" not in trace.flags and "prefetch_miss" in trace.flags


@pytest.mark.asyncio
async def test_no_keyword_no_prefetch():
    """날씨·카테고리 키워드가 없으면 미리 실행하지 않는다 — LLM 호출 1번만 실행"""
    search = AsyncMock(return_value={"places": [{"name": "슨푸성"}]})
    _, trace = await _run_turn(
        "시즈오카 볼거리 알려줘",
        [{"name": "search_places", "args": {"category": "관광지"}, "id": "call-1"}],
        {"search_places": search},
    )

    assert search.await_count == 1
    assert not {"prefetch_hit", "prefetch_miss"} & set(trace.flags)


@pytest.mark.asyncio
async def test_failed_prefetch_still_completes_turn():
    """미리 실행이 예외를 내도 턴은 정상 완료 — 같은 호출이면 그때 정상 실행으로 대체한다"""
    weather = AsyncMock(side_effect=[RuntimeError("open-meteo down"), _weather(DAY1)])
    events, trace = await _run_turn("1일차 날씨 어때?", [_weather_call(DAY1)], {"get_weather": weather})

    assert events[-1]["type"] == "done"
    assert weather.await_count == 2
    assert trace.tool_calls[0]["ok"] is True


@pytest.mark.asyncio
async def test_unused_prefetch_is_cancelled_at_turn_end():
    """LLM이 그 tool을 안 부르면 남은 미리 실행을 턴 종료 때 취소하고 헛짚기로 기록한다"""
    started = asyncio.Event()
    cancelled = asyncio.Event()

    async def slow_weather(**_: object) -> dict:
        started.set()
        try:
            await asyncio.Event().wait()  # 끝나지 않는 조회
        except asyncio.CancelledError:
            cancelled.set()
            raise
        return {}

    events, trace = await _run_turn("1일차 날씨 어때?", [], {"get_weather": slow_weather})
    await asyncio.sleep(0)  # 취소가 task에 전달될 한 틱

    assert events[-1]["type"] == "done"
    assert started.is_set() and cancelled.is_set()
    assert "prefetch_miss" in trace.flags


# ── 예측 규칙 (순수 함수) ─────────────────────────────────────────────────────

def _predict(message: str, day_plans: list[ChatDayPlan] | None = None,
             center: tuple[float | None, float | None] = SEOUL) -> list[PrefetchCall]:
    return predict_tool_calls(message, TWO_DAYS if day_plans is None else day_plans, center[0], center[1], TODAY)


@pytest.mark.parametrize(("message", "expected"), [
    ("1일차 날씨 어때?", [{"date": DAY1}]),
    ("둘째 날 말고 마지막 날 비 와?", [{"date": DAY2}]),
    ("첫날 우산 챙겨야 해?", [{"date": DAY1}]),
    (f"{DAY2} 기온 알려줘", [{"date": DAY2}]),
    ("날씨 어때?", []),  # 여러 날 일정인데 날짜가 없다 — 어느 날인지 모른다
    ("오늘 날씨 어때?", []),  # LLM은 오늘 날짜를 모른다 — 넣을 날짜를 예측할 수 없다
    ("9일차 날씨", []),  # 일정에 없는 일차
    ("비용이 얼마나 들까?", []),  # '비' 단독은 날씨가 아니다
])
def test_weather_prediction(message: str, expected: list[dict]):
    calls = [c for c in _predict(message) if c.name == "get_weather"]
    assert [c.args for c in calls] == expected


def test_single_day_plan_weather_without_date():
    """하루짜리 일정이면 날짜 언급이 없어도 그 날을 물은 것으로 본다"""
    [call] = _predict("날씨 어때?", day_plans=TWO_DAYS[:1])
    assert call == PrefetchCall("get_weather", {"date": DAY1})


def test_weather_outside_forecast_window_is_skipped():
    """get_weather가 받지 않는 날짜(7일 이후)는 미리 돌릴 이득이 없다"""
    far = (TODAY + timedelta(days=30)).isoformat()
    assert _predict(f"{far} 날씨", day_plans=[ChatDayPlan(date=far, places=[])]) == []


@pytest.mark.parametrize(("message", "category"), [
    ("근처 맛집 추천해줘", "식당"),
    ("조용한 카페 있어?", "카페"),
])
def test_search_prediction(message: str, category: str):
    assert _predict(message) == [PrefetchCall("search_places", {"category": category})]


@pytest.mark.parametrize("message", [
    "맛집이랑 카페 둘 다 알려줘",  # 카테고리가 둘 — LLM 판단에 맡긴다
    "가볼 만한 곳 알려줘",  # 카테고리가 불확실
])
def test_search_skipped_when_category_unclear(message: str):
    assert _predict(message) == []


def test_search_skipped_without_coords():
    """Places는 유료 — 좌표가 없으면 미리 실행하지 않는다"""
    assert _predict("맛집 추천해줘", center=(None, None)) == []


@pytest.mark.parametrize("message", [
    "1일차에 맛집 추가해줘",
    "1일차 날씨 보고 카페로 바꿔줘",
    "3박4일 일정 짜줘",
    "첫날 예산 얼마나 들어?",
    "슨푸성 빼줘",
])
def test_only_read_only_tools_are_predicted(message: str):
    """제안·생성·LLM 호출 tool은 어떤 질문에도 예측하지 않는다"""
    assert {c.name for c in _predict(message)} <= PREFETCHABLE_TOOLS


@pytest.mark.asyncio
async def test_prefetcher_refuses_non_prefetchable_tools():
    """예측 함수가 실수로 내보내도 상태를 바꾸는 tool은 실행하지 않는다"""
    propose = AsyncMock(return_value={})
    prefetcher = Prefetcher()
    prefetcher.start([PrefetchCall("propose_add_places", {"places": []})], {"propose_add_places": propose}, {})
    await asyncio.sleep(0)

    assert propose.await_count == 0
    assert prefetcher.close() == 0


def test_empty_keyword_matches_omitted_keyword():
    """search_places의 keyword=""는 생략과 같다 — 같은 호출로 본다. 다른 keyword는 다른 호출"""
    base = match_key("search_places", {"category": "식당"})
    assert match_key("search_places", {"category": "식당", "keyword": ""}) == base
    assert match_key("search_places", {"category": "식당", "keyword": "라멘"}) != base
