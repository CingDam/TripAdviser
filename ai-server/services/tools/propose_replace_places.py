"""기존 장소를 다른 장소로 교체 제안 — "비 오니까 실내로 바꿔줘" 같은 시나리오용.

propose_add_places와 동일하게 외부 호출 없이 입력 정리만 한다.
agent_service가 ChatAction(action_type="replace", remove_names=..., places=...)로 직렬화.
"""
from services.tools.base import ToolSpec
from services.tools.proposal_check import (
    all_existing_error, check_date, is_true, match_removals, split_existing,
)
import logging

logger = logging.getLogger(__name__)

ALLOWED_CATEGORIES = {"관광지", "식당", "카페", "쇼핑", "자연", "문화"}

PROPOSE_REPLACE_PLACES_SCHEMA = {
    "name": "propose_replace_places",
    "description": (
        "기존 일정의 장소를 다른 장소로 교체하거나, 잘못 들어간 장소를 삭제할 것을 제안한다. "
        "예: 비 예보 시 야외 장소를 실내로 변경(교체), 일정과 무관한 장소를 빼기(삭제). "
        "삭제만 할 때는 add_places를 빈 배열로 두고 remove_names만 채운다. "
        "사용자가 [적용] 버튼을 눌러야 실제로 반영된다."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "date": {
                "type": "string",
                "description": (
                    "교체할 날짜 YYYY-MM-DD. "
                    "대화에서 날짜를 추론할 수 있으면 반드시 채워라 — "
                    "'2일차', '토요일', '첫날' 등은 day_plans의 date 값으로 변환. "
                    "완전히 알 수 없을 때만 비워둔다."
                ),
            },
            "remove_names": {
                "type": "array",
                "description": "현재 일정에서 제거할 장소명 목록",
                "items": {"type": "string"},
            },
            "add_places": {
                "type": "array",
                "description": "대신 추가할 장소 목록 — 삭제만 할 경우 빈 배열",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": {"type": "string"},
                        "category": {"type": "string", "enum": list(ALLOWED_CATEGORIES)},
                    },
                    "required": ["name", "category"],
                },
            },
            "place_city": {
                "type": "string",
                "description": (
                    "추가하는 장소들이 실제로 위치한 도시명. "
                    "일정 여행지와 다를 때 명시 — 예: 교토 일정에 오사카 장소 교체 시 '오사카'."
                ),
            },
            "allow_existing": {
                "type": "boolean",
                "description": (
                    "이미 일정에 있는 장소를 다시 넣어도 되는지. 기본 false. "
                    "사용자가 같은 장소를 한 번 더 넣거나 다른 날로 옮겨 달라고 직접 말했을 때만 true."
                ),
            },
        },
        "required": ["date", "remove_names"],
    },
}


async def execute_propose_replace_places(
    date: str = "",
    remove_names: list | None = None,
    add_places: list | None = None,  # 삭제 전용 호출 시 LLM이 생략 가능
    place_city: str = "",
    allow_existing: object = False,
    _day_plans: list | None = None,
    city: str = "",
    city_name: str = "",
    **_: object,
) -> dict:
    """입력 정리 후 제안을 반환 — 일정과 어긋나면 error로 돌려 LLM이 고치게 한다."""
    date = str(date or "").strip()
    date_error = check_date(date, _day_plans)
    if date_error:
        return date_error

    remove_names = remove_names or []
    add_places = add_places or []
    clean_remove = [str(n).strip() for n in remove_names if str(n).strip()][:10]
    normalized_add: list[dict] = []
    for p in add_places[:10]:
        if not isinstance(p, dict):
            continue
        name = str(p.get("name", "")).strip()
        category = p.get("category")
        if not name:
            continue
        if category and category not in ALLOWED_CATEGORIES:
            category = None
        normalized_add.append({"name": name, "category": category})

    # 지울 이름은 그 날 일정의 실제 이름으로 — 하나도 없으면 눌러도 아무것도 안 지워지는 버튼이 된다
    clean_remove, missing, remove_error = match_removals(clean_remove, date, _day_plans)
    if remove_error:
        return remove_error

    # 대신 넣을 장소가 전부 이미 일정에 있으면 '교체'가 삭제만 남는다 — 조용히 바꾸지 않고 다시 고르게 한다
    normalized_add, skipped = split_existing(normalized_add, None if is_true(allow_existing) else _day_plans)
    if skipped and not normalized_add:
        return all_existing_error(skipped)

    result = {
        "proposal_type": "replace",
        "date": date,
        "remove_names": clean_remove,
        "add_places": normalized_add,
        "remove_count": len(clean_remove),
        "add_count": len(normalized_add),
        # place_city: 교체할 장소의 실제 위치 도시 (일정 여행지와 다를 수 있음)
        "city": place_city or city or city_name or None,
    }
    # 답변 모델이 빠진 항목을 '바꿨다'고 쓰지 않게 알려 준다
    if missing:
        result["skipped_missing"] = missing
    if skipped:
        result["skipped_existing"] = skipped
    return result


# ThinkingBox 요약 — 결과의 "error"는 agent_service가 공통 처리
def summarize(result: dict) -> tuple[str, bool]:
    return (
        f"{result.get('remove_count', 0)}곳 → {result.get('add_count', 0)}곳 교체 제안",
        True,
    )


TOOL = ToolSpec(schema=PROPOSE_REPLACE_PLACES_SCHEMA, execute=execute_propose_replace_places, label="교체 제안 정리 중", summarize=summarize)
