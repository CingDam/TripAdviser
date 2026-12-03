"""챗봇 tool 대화의 thought_signature 가드 — 2026-12-03 운영 장애 회귀 방지

Google은 2026-12-01부터 gemini-2.5-pro·2.5-flash를 Gemini 3.x로 대신 처리해, 대화 기록의
functionCall에 서명이 없으면 400으로 거부한다. 챗봇은 tool 판단(flash-lite, 서명 없음)이 만든
functionCall을 상위 모델(당시 답변 2.5-pro, 지금은 보정 모델)에 넘기므로, 래퍼가 검사 건너뛰기 값을 채워 줘야 동작한다.

네트워크 없이 요청 본문만 만들어 확인한다. 래퍼 내부(`_prepare_request`, `RunnableBinding`의
`.bound`·`.kwargs`)에 기대므로 버전을 올리면 깨질 수 있다 — AttributeError면 내부 이름이 바뀐 것,
assert 실패면 서명 처리가 사라진 것이다. 어느 쪽이든 이 동작이 유지되는지 다시 확인하라는 신호로 둔다.
"""
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from config import settings
from services.agent_service import _format_tools_for_gemini

SKIP_VALIDATOR = "skip_thought_signature_validator"


def _function_call_signatures(model: str) -> list[object]:
    """tool 호출이 한 번 섞인 대화를 model용 요청으로 만들고, functionCall 부분의 서명을 모은다"""
    history = [
        SystemMessage("지시문"),
        HumanMessage("질문"),
        # 다른 모델(flash-lite)이 만든 호출처럼 서명이 없는 functionCall
        AIMessage(content="", tool_calls=[
            {"name": "generate_full_itinerary", "args": {"city": "시즈오카"}, "id": "c1"},
        ]),
        ToolMessage(content='{"ok": 1}', tool_call_id="c1"),
    ]
    llm = ChatGoogleGenerativeAI(model=model, google_api_key="test", max_retries=0)
    bound = llm.bind_tools(_format_tools_for_gemini())
    request = bound.bound._prepare_request(history, tools=bound.kwargs.get("tools"))
    contents = request["contents"] if isinstance(request, dict) else request.contents
    return [
        part.thought_signature
        for content in contents
        for part in content.parts or []
        if part.function_call
    ]


def test_reply_model_gets_skip_validator_for_unsigned_call():
    """답변 모델에 넘기는 서명 없는 functionCall에는 검사 건너뛰기 값이 들어가야 한다"""
    assert _function_call_signatures(settings.agent_reply_model) == [SKIP_VALIDATOR]


def test_force_propose_model_gets_skip_validator_for_unsigned_call():
    """버튼 보정 모델도 같은 대화 기록을 받으므로 같은 처리가 필요하다"""
    assert _function_call_signatures(settings.agent_force_propose_model) == [SKIP_VALIDATOR]
