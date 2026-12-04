"""전체 일정 자동생성 제안 — AI는 직접 생성하지 않는다.

이 tool은 외부 호출 없이 입력(날짜별 도시·스타일)을 정리해 반환한다.
agent_service가 결과를 GenerateAction으로 변환 →
클라이언트가 [생성]/[취소] 버튼이 있는 확인 카드로 렌더하고,
[생성] 클릭 시 runFullGenerate(다일정 자동생성)를 실행한다.

기존 클라이언트의 정규식 의도 분류(detectFullGenerate)를 대체 —
LLM이 대화 문맥으로 자동생성 의도와 날짜별 도시를 직접 판단한다.
"""
from services.tools.base import ToolSpec
import logging
import re

logger = logging.getLogger(__name__)

# day_cities·regenerate_dates 검증용 — 클라이언트 dayPlans의 date와 같은 YYYY-MM-DD 형식만 통과
_DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')

GENERATE_FULL_ITINERARY_SCHEMA = {
    "name": "generate_full_itinerary",
    "description": (
        "사용자가 여행 전체 일정을 자동으로 짜달라고 요청할 때 호출한다. "
        "예: '3박4일 일정 짜줘', '처음부터 만들어줘', '교토 갔다가 오사카도 들르는 일정 좀'. "
        "AI는 직접 생성하지 않고 이 tool로 제안만 한다 — 사용자가 [생성] 버튼을 눌러야 실행된다. "
        "특정 날짜에 장소 몇 개만 추가하는 것은 propose_add_places를 쓰고, "
        "이 tool은 여러 날에 걸친 전체 일정 생성에만 사용한다. "
        "기본적으로 day_plans에 이미 장소가 채워진 날은 건너뛰고 비어 있는 날만 채운다. "
        "단, 사용자가 '첫날만 다시 짜줘', '2일차 새로 짜줘'처럼 이미 채워진 특정 날을 "
        "다시 짜달라고 하면 그 날짜들을 regenerate_dates에 담는다 — 그 날들은 기존 장소를 "
        "비우고 새로 채운다(공항·호텔은 유지)."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            # 날짜를 키로 쓰는 자유 형식 객체(additionalProperties)는 Gemini 3 tool 판단 모델이
            # 비우거나 {"FF": "value"}처럼 망가뜨렸다(평가 2026-12-04) — 고정 필드 목록으로 받는다
            "day_cities": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "date": {"type": "string", "description": "YYYY-MM-DD — day_plans의 date"},
                        "city": {"type": "string", "description": "그 날 도시명(화살표·괄호·_skip 규칙은 아래)"},
                    },
                    "required": ["date", "city"],
                },
                "description": (
                    "날짜별 방문 도시 목록. 항목마다 date(YYYY-MM-DD)와 city(도시명). "
                    "예: [{\"date\": \"2025-06-01\", \"city\": \"오사카\"}, {\"date\": \"2025-06-02\", \"city\": \"교토\"}]. "
                    "사용자가 '첫날 오사카, 둘째날 교토'처럼 날짜별 도시를 말하면 day_plans의 date에 매핑해 채운다. "
                    "**하루 안에서 도시가 바뀌면 화살표(→)로 연결한다** — 예: 사용자가 "
                    "'3일차는 교토에서 오후까지 보내고 오사카로 복귀해 저녁 먹고 쇼핑할거야'라고 하면 "
                    "그 날 city를 \"교토→오사카\"로 넣는다(오전·오후=교토, 저녁·쇼핑=오사카로 자동 배치된다). "
                    "**사용자가 '며칠차에 OO를 넣어줘'처럼 특정 날짜에 특정 장소를 콕 집으면, 그 날 도시명 뒤 "
                    "괄호 안에 그 장소들을 적는다** — 예: 사용자가 '1일차는 오사카에서 오사카 성이랑 우메다, "
                    "2일차는 유니버설'이라고 하면 [{\"date\": \"2025-06-01\", \"city\": \"오사카 (오사카 성, 우메다 공중정원)\"}, "
                    "{\"date\": \"2025-06-02\", \"city\": \"오사카 (유니버설 스튜디오 재팬)\"}]처럼 넣는다. 그러면 그 장소가 반드시 그 날에 들어간다. "
                    "같은 도시를 여러 날 방문할 때 어느 날에 무엇을 넣을지 사용자가 지정했다면 must_visit이 아니라 여기 괄호로 적어야 정확히 그 날에 배치된다. "
                    "이동/귀국일처럼 장소를 만들지 않을 날은 city에 \"_skip\"을 넣는다. "
                    "단일 도시 여행이거나 날짜별 도시가 불명확하면 비워둔다 — 그러면 destination 도시로 전체 생성한다."
                ),
            },
            "style": {
                "type": "string",
                "description": (
                    "여행 스타일 힌트 — 사용자가 언급한 취향을 그대로 전달. "
                    "예: '맛집 위주', '느긋하게 카페 투어', '아이와 함께'. 없으면 비워둔다."
                ),
            },
            "must_visit": {
                "type": "array",
                "items": {"type": "string"},
                "description": (
                    "사용자가 '꼭 가고 싶다'고 콕 집어 말한 구체적 장소·랜드마크·세부 지역. "
                    "예: '유니버설 스튜디오', '후시미 이나리', '에펠탑', '교토 기온 근처'. "
                    "여러 도시 일정이면 각 장소가 속한 도시 날짜에 자동 배치되므로 날짜는 신경 쓰지 않고 이름만 넣는다. "
                    "단, 사용자가 '몇 일차에'라고 날짜까지 콕 집은 장소는 여기 말고 day_cities 괄호에 적는다 — 그래야 정확히 그 날에 들어간다. "
                    "여기는 '도시는 알지만 어느 날인지는 맡기는' 필수 장소용이다. "
                    "특정 장소 언급이 없으면 빈 배열로 둔다 — '맛집 위주' 같은 취향은 여기가 아니라 style에 넣는다."
                ),
            },
            "regenerate_dates": {
                "type": "array",
                "items": {"type": "string"},
                "description": (
                    "이미 장소가 채워져 있는데 사용자가 '다시 짜달라'고 콕 집은 날짜(YYYY-MM-DD). "
                    "예: '첫날만 다시 짜줘' → 그 첫날 날짜를 넣는다. 이 날들은 기존 일반 장소를 비우고 새로 채운다. "
                    "비어 있는 날을 처음 채우는 경우는 여기 넣지 않는다 — 그건 기본 동작이다. "
                    "사용자가 '몇 일차'로 말하면 day_plans의 date 순서로 환산해 실제 날짜를 넣는다."
                ),
            },
        },
        "required": [],
    },
}


async def execute_generate_full_itinerary(
    day_cities: list | dict | None = None,
    style: str = "",
    must_visit: list | None = None,
    regenerate_dates: list | None = None,
    _day_plans: list | None = None,
    city: str = "",
    city_name: str = "",
    **_: object,  # agent_service가 주입하는 좌표 등 미사용 컨텍스트 흡수
) -> dict:
    """입력 검증 후 정리된 자동생성 제안을 반환. 외부 호출 없음."""
    # day_cities 검증 — 날짜가 YYYY-MM-DD이고 도시가 비어 있지 않은 항목만 통과(LLM 값은 믿지 않는다).
    # 스키마는 [{date, city}] 목록이지만, 예전 형식({날짜: 도시})도 받는다. 결과는 기존대로 {날짜: 도시}
    if isinstance(day_cities, dict):
        pairs = list(day_cities.items())
    elif isinstance(day_cities, list):
        pairs = [(item.get("date"), item.get("city")) for item in day_cities if isinstance(item, dict)]
    else:
        pairs = []
    normalized_cities: dict[str, str] = {}
    for date, c in pairs:
        if not isinstance(date, str) or not isinstance(c, str):
            continue
        date, c = date.strip(), c.strip()
        if _DATE_RE.match(date) and c:
            normalized_cities[date] = c

    # must_visit 검증 — 문자열 항목만, 공백 제거 후 빈 값·중복 제외. 프롬프트 폭주 방지로 최대 10개
    normalized_must: list[str] = []
    if isinstance(must_visit, list):
        for name in must_visit:
            if not isinstance(name, str):
                continue
            name = name.strip()
            if name and name not in normalized_must:
                normalized_must.append(name)
        normalized_must = normalized_must[:10]

    # regenerate_dates 검증 — YYYY-MM-DD 형식 문자열만, 공백 제거 후 중복 제외
    normalized_regen: list[str] = []
    if isinstance(regenerate_dates, list):
        for d in regenerate_dates:
            if not isinstance(d, str):
                continue
            d = d.strip()
            if _DATE_RE.match(d) and d not in normalized_regen:
                normalized_regen.append(d)

    return {
        "proposal_type": "generate",
        "city": city or city_name or "",
        "day_cities": normalized_cities,
        "style": style.strip() or None,
        "must_visit": normalized_must,
        "regenerate_dates": normalized_regen,
        # 채울 수 있는 빈 날 수 — 요약/디버깅용
        "day_count": len(_day_plans) if _day_plans else 0,
    }


# ThinkingBox 요약 — 결과의 "error"는 agent_service가 공통 처리
def summarize(result: dict) -> tuple[str, bool]:
    cities = result.get("day_cities") or {}
    must = result.get("must_visit") or []
    regen = result.get("regenerate_dates") or []
    if regen:
        base = f"{len(regen)}개 날짜 재생성 제안"
    else:
        base = f"{len(cities)}개 날짜 도시 매핑 + 전체 일정 제안" if cities else "전체 일정 자동생성 제안"
    return (f"{base} (필수 {len(must)}곳)" if must else base), True


TOOL = ToolSpec(schema=GENERATE_FULL_ITINERARY_SCHEMA, execute=execute_generate_full_itinerary, label="전체 일정 구상 중", summarize=summarize)
