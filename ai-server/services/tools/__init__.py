"""Agent loop가 호출 가능한 tool들 — Gemini function calling으로 노출된다.

각 tool 모듈은 ToolSpec 하나(TOOL)를 export한다 (계약은 services/tools/base.py).
새 tool 추가 = 모듈 작성 + 아래 TOOLS에 한 줄. agent loop(agent_service)는 수정하지 않는다.
"""
from services.tools import (
    compare_places,
    estimate_budget,
    evaluate_day_balance,
    generate_full_itinerary,
    get_directions,
    get_trip_context,
    get_weather,
    propose_add_places,
    propose_app_action,
    propose_replace_places,
    search_places,
)
from services.tools.base import ToolSpec

# 순서 = Gemini에 노출되는 function declaration 순서
TOOLS: list[ToolSpec] = [
    search_places.TOOL,
    get_weather.TOOL,
    get_directions.TOOL,
    compare_places.TOOL,
    get_trip_context.TOOL,
    evaluate_day_balance.TOOL,
    estimate_budget.TOOL,
    propose_add_places.TOOL,
    propose_replace_places.TOOL,
    generate_full_itinerary.TOOL,
    propose_app_action.TOOL,
]

TOOLS_BY_NAME: dict[str, ToolSpec] = {t.name: t for t in TOOLS}
if len(TOOLS_BY_NAME) != len(TOOLS):  # 이름 중복은 시작 시점에 바로 실패
    raise RuntimeError("tool 이름이 중복됐습니다")

# 기존 사용처 호환용 파생 뷰
TOOL_SCHEMAS = [t.schema for t in TOOLS]
TOOL_EXECUTORS = {t.name: t.execute for t in TOOLS}
TOOL_LABELS = {t.name: t.label for t in TOOLS}
