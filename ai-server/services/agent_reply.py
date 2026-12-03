"""챗봇 Agent의 최종 답변 후처리 — 빈 답변 재생성, 후속 질문, 버튼 약속 보정, proposal → ChatAction 변환."""
import logging
import re

from langchain_core.messages import BaseMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from core.models import ChatAction, ChatActionPlace, GenerateAction
from services.tools import TOOL_EXECUTORS

logger = logging.getLogger(__name__)


async def _force_plain_reply(
    messages: list[BaseMessage],
    reply_llm_with_tools: ChatGoogleGenerativeAI,
) -> str:
    """Pro가 tool_call만 반환해 답변이 빈 경우, tool 호출을 금지하고 답변만 한 번 더 받는다.

    tool이 bind된 상태에서 Pro가 텍스트 대신 또 tool을 부르려 하면 토큰이 0개가 된다.
    messages에 ToolMessage가 섞여 있어 tool 미바인드 호출은 400 위험이 있으므로,
    bind는 유지하되 "tool 호출 금지·답변만" 지시로 문장 생성을 강제한다.
    실패 시 안내 문구로 폴백 — 빈 답변이 사용자에게 가지 않게 한다.
    """
    no_tool = SystemMessage(content=(
        "tool을 절대 호출하지 마라. 지금까지의 결과만으로 사용자에게 한국어 답변 문장을 작성해라."
    ))
    try:
        response = await reply_llm_with_tools.ainvoke(messages + [no_tool])
        text = response.content if hasattr(response, "content") else ""
        if isinstance(text, str) and text.strip():
            return text.strip()
    except Exception as e:
        logger.warning("답변 강제 재생성 실패 — error:%s", type(e).__name__)
    return "요청하신 내용을 정리하는 데 어려움이 있었어요. 조금 더 구체적으로 다시 말씀해 주시겠어요?"


# 후속 질문 — 답변 흐름을 이어갈 짧은 질문 2개. 사용자가 다음에 뭘 물을지 막막하지 않게 한다.
_FOLLOW_UP_RE = re.compile(r"^\s*[-*\d.)\]]+\s*")


async def _generate_follow_ups(
    user_msg: str,
    reply_text: str,
    llm: ChatGoogleGenerativeAI,
) -> list[str]:
    """방금 대화 맥락에 맞는 후속 질문 2개를 생성한다.

    스트리밍 답변(Pro) 본문에 섞으면 JSON·목록이 화면에 노출되므로 별도 경량 호출로 분리한다.
    실패하면 빈 리스트 — 클라이언트가 규칙 기반 칩으로 폴백한다.
    """
    # 지시문(system)과 사용자 데이터(human)를 분리 — 인젝션 방어 (security.md)
    instruction = SystemMessage(content=(
        "다음 대화를 보고 사용자가 자연스럽게 이어서 물어볼 만한 "
        "짧은 후속 질문 2개만 만들어라. 각 질문은 한 줄, 12자~20자 내외의 구어체 한국어로. "
        "번호·기호·따옴표 없이 질문만 줄바꿈으로 구분해 출력해라."
    ))
    data = HumanMessage(content=f"사용자: {user_msg[:300]}\nAI: {reply_text[:600]}")
    try:
        response = await llm.ainvoke([instruction, data])
        raw = response.content if hasattr(response, "content") else ""
        if not isinstance(raw, str):
            return []
    except Exception as e:
        logger.warning("follow_ups 생성 실패 — error:%s", type(e).__name__)
        return []

    # 줄 단위로 끊고 번호·기호 접두사를 제거 — 모델이 "1. ", "- " 등을 붙여도 정리
    candidates = [_FOLLOW_UP_RE.sub("", line).strip().strip('"') for line in raw.splitlines()]
    return [c for c in candidates if c][:2]


# 답변에 이 문구가 있으면 사용자에게 버튼을 약속한 것 — propose/generate tool이 함께 호출됐어야 한다
_BUTTON_HINTS = ("[적용]", "[생성]")

# 버튼을 약속한 답변에 맞춰 강제 호출할 tool — 다른 tool(search 등) 재실행 방지로 후보를 좁힌다
_PROPOSE_TOOL_NAMES = (
    "propose_add_places",
    "propose_replace_places",
    "generate_full_itinerary",
)


def _mentions_button(text: str) -> bool:
    """최종 답변이 [적용]·[생성] 버튼을 언급하는지 — propose 누락 보정 트리거."""
    return any(hint in text for hint in _BUTTON_HINTS)


# 버튼을 약속하는 문장 패턴 — 보정 실패 시 이 문장만 통째로 걷어내 거짓 안내를 막는다.
# [적용]/[생성]이 들어간 문장 단위로 제거 → 추천·설명 본문은 살리고 안내 문구만 도려낸다.
_PROMISE_SENTENCE_RE = re.compile(r"[^.!?\n]*\[(?:적용|생성)\][^.!?\n]*[.!?]?")


def _strip_button_promise(text: str) -> str:
    """버튼을 약속했지만 action을 못 만든 경우, 약속 문장을 제거하고 대체 안내를 붙인다.

    Flash/Pro 분리 구조상 Pro가 "[적용] 누르세요"라고 써도 propose가 빠지면 버튼이 안 뜬다.
    보정(_force_propose)까지 실패하면 약속이 거짓이 되므로, 해당 문장을 도려내고
    "직접 추가/수정해 달라"는 솔직한 안내로 대체한다 — 사용자가 없는 버튼을 찾지 않게.
    """
    cleaned = _PROMISE_SENTENCE_RE.sub("", text).strip()
    # 약속 문장이 답변 전부였을 수도 있다 — 그 경우 본문이 비므로 안내만 남긴다
    fallback = "아래 일정 패널에서 직접 추가하거나 수정해 주세요. 다시 요청해 주시면 도와드릴게요!"
    return f"{cleaned}\n\n{fallback}" if cleaned else fallback


async def _force_propose(
    messages: list[BaseMessage],
    llm_with_tools: ChatGoogleGenerativeAI,
    tool_context: dict[str, object],
) -> list[dict]:
    """답변은 버튼을 약속했는데 propose tool이 빠진 경우, tool 단계를 한 번 더 강제한다.

    Flash(tool 판단)와 Pro(답변 생성)가 분리돼 있어, Pro가 "[적용] 누르세요"라고 써도
    Flash가 propose를 빠뜨리면 버튼이 안 뜬다. 방금 답변 맥락 그대로 propose만 끌어내
    proposals를 채운다 — 실패하면 빈 리스트(버튼 없이 답변만 나감).
    """
    # 지시문이므로 SystemMessage — 사용자 입력과 섞이지 않게 역할 분리 (security.md)
    nudge = SystemMessage(content=(
        "방금 답변에서 [적용] 또는 [생성] 버튼을 안내했는데 해당 tool을 호출하지 않았다. "
        "버튼이 화면에 뜨려면 지금 propose_add_places / propose_replace_places / "
        "generate_full_itinerary 중 답변 내용과 일치하는 tool을 반드시 호출해라. "
        "추가/추천이면 propose_add_places, 교체/삭제면 propose_replace_places, "
        "여러 날 전체 일정이면 generate_full_itinerary다. tool만 호출하고 텍스트는 쓰지 마라."
    ))
    try:
        response = await llm_with_tools.ainvoke(messages + [nudge])
    except Exception as e:
        logger.warning("propose 강제 재호출 실패 — error:%s", type(e).__name__)
        return []

    forced: list[dict] = []
    for call in getattr(response, "tool_calls", None) or []:
        name = call.get("name", "")
        if name not in _PROPOSE_TOOL_NAMES:
            continue
        executor = TOOL_EXECUTORS.get(name)
        if executor is None:
            continue
        injected = {**(call.get("args", {}) or {})}
        for ctx_key in ("city", "city_name", "center_lat", "center_lng", "_day_plans"):
            if ctx_key not in injected and ctx_key in tool_context:
                injected[ctx_key] = tool_context[ctx_key]
        try:
            result = await executor(**injected)
        except Exception as e:
            logger.warning("강제 propose 실행 실패 — name:%s error:%s", name, type(e).__name__)
            continue
        if isinstance(result, dict) and "error" not in result:
            forced.append(result)
    return forced


def _build_action(proposals: list[dict], city: str = "") -> ChatAction | None:
    """propose_* tool 결과들 중 가장 마지막 것을 ChatAction으로 변환.

    한 응답에 여러 proposal이 있어도 UI가 카드 하나만 보여주므로 마지막 것 우선.
    city fallback 우선순위: proposal["city"] > conversation_city 인자
    """
    if not proposals:
        return None
    last = proposals[-1]
    # proposal 자체에 city가 있으면 우선, 없으면 conversation_city 인자 사용
    resolved_city = last.get("city") or city or None
    if last.get("proposal_type") == "generate":
        # 전체 일정 자동생성 제안 — places 없이 generate 필드만 채운다
        return ChatAction(
            places=[],
            generate=GenerateAction(
                city=resolved_city or "",
                day_cities=last.get("day_cities", {}),
                style=last.get("style"),
                must_visit=last.get("must_visit", []),
                regenerate_dates=last.get("regenerate_dates", []),
            ),
        )
    if last.get("proposal_type") == "add":
        places = [
            ChatActionPlace(name=p["name"], category=p.get("category"))
            for p in last.get("places", [])
        ]
        if not places:
            return None
        return ChatAction(places=places, target_date=last.get("date"), city=resolved_city)
    if last.get("proposal_type") == "replace":
        places = [
            ChatActionPlace(name=p["name"], category=p.get("category"))
            for p in last.get("add_places", [])
        ]
        remove_names = last.get("remove_names", [])
        # add_places가 비어도 remove_names가 있으면 '삭제 전용' 제안으로 유효
        # (잘못 삽입된 장소를 [적용]으로 제거하는 케이스 — 추가 장소 없이 삭제만)
        if not places and not remove_names:
            return None
        return ChatAction(
            places=places,
            target_date=last.get("date"),
            remove_names=remove_names,
            city=resolved_city,
        )
    return None
