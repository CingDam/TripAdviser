"""AgentTrace — 턴 기록 문서 구성·토큰 합산·실패 플래그. 네트워크 저장은 끈 상태로 검증한다."""
import pytest

from config import settings
from services.agent_trace import AgentTrace


@pytest.fixture(autouse=True)
def no_save(monkeypatch):
    monkeypatch.setattr(settings, "agent_trace_enabled", False)


def _trace() -> AgentTrace:
    return AgentTrace("오사카 맛집 추천해줘", "오사카", history_turns=2, day_count=3)


def test_tokens_summed_per_model_and_total():
    t = _trace()
    t.usage.usage_metadata = {
        "gemini-2.5-flash-lite": {"input_tokens": 1000, "output_tokens": 50, "total_tokens": 1050,
                                  "input_token_details": {"cache_read": 800}},
        "gemini-2.5-pro": {"input_tokens": 1200, "output_tokens": 300, "total_tokens": 1500},
    }
    doc = t.to_doc("done", "답변", None, has_action=False)
    assert doc["tokens"]["input"] == 2200
    assert doc["tokens"]["output"] == 350
    assert doc["tokens"]["cached"] == 800
    assert {r["model"] for r in doc["tokens"]["byModel"]} == {"gemini-2.5-flash-lite", "gemini-2.5-pro"}


def test_tool_errors_and_not_ok_become_flags():
    t = _trace()
    t.tool_call(1, "search_places", {"query": "라멘"}, summary="0곳", ok=False)
    t.tool_call(1, "nope", {}, ok=False, error="unknown_tool")
    t.tool_call(2, "get_weather", {}, ok=False, error="TimeoutError")
    t.flag("max_steps")
    t.flag("max_steps")  # 중복은 한 번만
    doc = t.to_doc("max_steps", "", None, has_action=False)
    assert doc["flags"] == ["tool_not_ok", "unknown_tool", "tool_error", "max_steps"]
    assert doc["steps"] == 2
    assert doc["toolCalls"][0]["args"] == '{"query": "라멘"}'


def test_long_fields_are_clipped():
    t = AgentTrace("질" * 5000, "", 0, 0)
    t.tool_call(1, "search_places", {"q": "x" * 2000}, summary="ok")
    doc = t.to_doc("done", "답" * 1000, None, has_action=True)
    assert len(doc["question"]) <= 2001
    assert len(doc["toolCalls"][0]["args"]) <= 501
    assert len(doc["replyPreview"]) <= 301
    assert doc["replyLength"] == 1000


@pytest.mark.asyncio
async def test_finish_is_idempotent():
    t = _trace()
    assert not t.finished
    t.finish("done", reply="a")
    t.finish("error")  # 두 번째는 무시
    assert t.finished
