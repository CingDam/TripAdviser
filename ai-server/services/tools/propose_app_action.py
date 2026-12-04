"""화면에 이미 있는 기능을 버튼으로 제안 — 장소를 바꾸지 않는 일정 조작용.

요청 종류마다 tool을 새로 만들면 tool 판단 모델이 고를 선택지가 늘어 헷갈린다.
이 tool 하나에 action 이름만 늘린다. 실행은 클라이언트가 같은 기능(예: 일정 패널의 AI 정렬)으로 한다 —
client components/plans/ai-chat/appActions.ts의 목록과 이름을 맞춘다.
"""
import re

from services.tools.base import ToolSpec

# action 이름 → (진행 표시용 짧은 이름, 판단 모델용 설명). 이 목록이 곧 허용 값이다(스키마 enum·실행 검증 공용)
APP_ACTIONS: dict[str, tuple[str, str]] = {
    "sort_day": (
        "동선 정렬",
        "그 날 장소는 그대로 두고 순서·시간대·이동 정류장만 다시 정리한다(일정 화면의 AI 정렬과 같다). "
        "'2일차 경로 복잡해 정리해줘', '동선 꼬였어', '순서 효율적으로 바꿔줘'처럼 장소를 빼거나 바꾸지 않고 "
        "순서만 정리하라는 요청에 쓴다",
    ),
}

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

PROPOSE_APP_ACTION_SCHEMA = {
    "name": "propose_app_action",
    "description": (
        "앱에 이미 있는 기능을 [버튼]으로 제안한다 — 사용자가 버튼을 눌러야 실행된다. "
        "장소를 추가·교체·삭제하는 요청은 propose_add_places·propose_replace_places를 쓰고, "
        "날짜를 통째로 다시 짜는 요청은 generate_full_itinerary를 쓴다. 할 수 있는 동작: "
        + " / ".join(f"{name}: {desc}" for name, (_, desc) in APP_ACTIONS.items())
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": list(APP_ACTIONS)},
            "date": {
                "type": "string",
                "description": "대상 날짜 YYYY-MM-DD — '2일차'·'첫날'은 day_plans의 date로 바꾼다",
            },
        },
        "required": ["action", "date"],
    },
}


async def execute_propose_app_action(
    action: str = "",
    date: str = "",
    _day_plans: list | None = None,
    **_: object,  # agent_service가 주입하는 도시·좌표 등 미사용 컨텍스트 흡수
) -> dict:
    """입력 검증 후 제안을 돌려준다. 외부 호출 없음 — 잘못된 값은 error로 돌려 LLM이 고치게 한다."""
    action, date = str(action).strip(), str(date).strip()
    if action not in APP_ACTIONS:
        return {"error": f"알 수 없는 동작: {action} — 가능한 값: {', '.join(APP_ACTIONS)}"}
    if not _DATE_RE.match(date):
        return {"error": "date는 YYYY-MM-DD 형식이어야 합니다"}
    known_dates = [d.date if hasattr(d, "date") else d.get("date") for d in (_day_plans or [])]
    if known_dates and date not in known_dates:
        return {"error": f"일정에 없는 날짜입니다: {date}"}
    return {"proposal_type": "app_action", "action": action, "date": date}


def _summarize(result: dict) -> tuple[str, bool]:
    label = APP_ACTIONS.get(str(result.get("action")), ("화면 동작", ""))[0]
    return f"{result.get('date', '')} {label} 제안", True


TOOL = ToolSpec(
    schema=PROPOSE_APP_ACTION_SCHEMA,
    execute=execute_propose_app_action,
    label="화면 동작 준비",
    summarize=_summarize,
)
