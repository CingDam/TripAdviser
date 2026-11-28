import asyncio
import json
import logging
import re
import time
import httpx
from langchain_google_genai import ChatGoogleGenerativeAI

from config import nest_headers, settings
from core.geo import haversine_km
from core.llm_errors import is_quota_error
from core.models import Place
from core.prompts import transit_prompt

logger = logging.getLogger(__name__)

# 허용 이동수단 — 첫 장소(None)는 별도 허용. 허용값 밖이면 None으로 보정해 배지만 누락시키고 정렬은 살린다
VALID_TRANSIT_MODES = {"도보", "전철", "버스", "기차", "차량"}

# 차량 미사용 여행일 때 프롬프트에 추가 주입하는 제약 — 프롬프트 무시 대비로 응답 검증에서도 차량을 걸러낸다
NO_CAR_RULE = (
    '- **중요**: 이번 여행은 차량(렌터카·자가용)을 사용하지 않는다. "차량"을 절대 선택하지 말고, '
    "대중교통이 닿기 어려운 외곽·자연 명소도 버스 또는 기차 중 더 그럴듯한 수단으로 표기한다"
)

# Gemini 2.5 Flash — 이동수단 분류는 정렬보다 가벼운 작업이라 타임아웃·추론을 더 짧게 잡는다
# temperature=0.2 — 결정적 분류 (창의성 불필요)
# max_retries=0 — 지수 백오프 블로킹 방지 (sort와 동일 정책)
_llm = ChatGoogleGenerativeAI(
    model="gemini-2.5-flash",
    google_api_key=settings.gemini_api_key,
    temperature=0.2,
    request_timeout=settings.llm_timeout_transit,
    max_retries=0,
    thinking_budget=settings.transit_thinking_budget,
)


def _serialize_for_prompt(places: list[Place]) -> str:
    # 이동수단 판단에 필요한 최소 정보만 — 이름·types·좌표. 정렬용 메타는 불필요
    return json.dumps(
        [
            {
                "place_id": p.place_id,
                "name": p.name,
                "types": p.types,
                "lat": p.location.lat,
                "lng": p.location.lng,
            }
            for p in places
        ],
        ensure_ascii=False,
    )


def _extract_json(text: str) -> dict:
    """sort_service._extract_json과 동일한 3단계 파싱 — 코드블록·순수JSON·혼합텍스트 대응"""
    cleaned = text.strip()

    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL)
    if fence:
        return json.loads(fence.group(1))

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        return json.loads(cleaned[start:end + 1])

    raise json.JSONDecodeError("JSON을 찾을 수 없음", cleaned, 0)


async def estimate_transit_modes(ordered_places: list[Place], use_car: bool = True) -> dict[str, str | None]:
    """정렬된 순서의 장소들에 대해 place_id → 이동수단 맵을 추정한다.

    use_car=False면 '차량'을 후보에서 제외한다 — 뚜벅이 여행에 차로 이동 안내가 나가지 않게.

    이동수단은 보조 정보이므로 실패해도 정렬을 깨지 않는다 — 어떤 예외든 빈 맵을 반환해
    호출 측이 배지 없이 정렬 결과를 그대로 내보내게 한다 (배지 누락은 사소, 정렬 유실은 손해 큼).
    """
    if len(ordered_places) < 2:
        return {}  # 구간이 없으면 추정할 것이 없다

    chain = transit_prompt | _llm
    started_at = time.monotonic()
    try:
        response = await chain.ainvoke({
            "places": _serialize_for_prompt(ordered_places),
            "car_rule": "" if use_car else NO_CAR_RULE,
        })
        raw = response.content if hasattr(response, "content") else str(response)
        parsed = _extract_json(raw)
    except Exception as e:
        # quota는 운영 가시성을 위해 경고로, 그 외는 info — 어느 쪽이든 배지만 누락하고 정렬은 산다
        level = logging.WARNING if is_quota_error(e) else logging.INFO
        logger.log(level, "이동수단 추정 실패(배지 생략) — error_type:%s detail:%s", type(e).__name__, e)
        return {}

    if not isinstance(parsed, dict) or not isinstance(parsed.get("modes"), list):
        logger.info("이동수단 응답 형식 오류(배지 생략)")
        return {}

    valid_ids = {p.place_id for p in ordered_places}
    # 차량 미사용이면 응답 검증에서도 차량을 제외 — LLM이 프롬프트 제약을 무시해도 배지만 누락(None)되게
    allowed_modes = VALID_TRANSIT_MODES if use_car else VALID_TRANSIT_MODES - {"차량"}
    modes: dict[str, str | None] = {}
    for item in parsed["modes"]:
        if not isinstance(item, dict):
            continue
        pid = item.get("place_id")
        if pid not in valid_ids:
            continue
        mode = item.get("transit_mode")
        modes[pid] = mode if mode in allowed_modes else None

    llm_ms = int((time.monotonic() - started_at) * 1000)
    logger.info("이동수단 추정 완료 — places:%d개 llm:%dms", len(ordered_places), llm_ms)
    return modes


# ── 실제 데이터 기반 이동수단 판단 ─────────────────────────────────────────────
# 챗봇 일정 생성의 '하차역 넣기'(client insertTransitStops)와 같은 기준을 쓴다:
#   ~0.8km 도보 / 0.8~2.5km 실제 도보시간 15분 이내면 도보 / 그 이상은 탑승
# 탑승 구간의 수단은 도착지 근처에 실제로 있는 역·정류장 종류로 정한다(지하철역 → 전철 등).
# 근처에 역이 없어 못 정한 구간만 기존 AI 추정으로 채운다 — 데이터가 있는 곳은 추측하지 않는다.
WALK_CONFIRM_KM = 0.8
TRANSIT_CONFIRM_KM = 2.5
WALK_LIMIT_MIN = 15
INTERCITY_KM = 30
NEARBY_TRANSIT_RADIUS_M = 1000
_RAIL_TYPES = {"subway_station", "light_rail_station", "train_station"}
_BUS_TYPES = {"bus_station", "bus_stop", "transit_station"}
# 구간 조회 동시 실행 상한 — Nest·Google 쪽에 순간 부하를 몰지 않게
_LOOKUP_CONCURRENCY = 4


async def _nest_post(path: str, payload: dict):
    async with httpx.AsyncClient(timeout=8.0) as client:
        res = await client.post(f"{settings.nest_url}/api/place-search/{path}", json=payload, headers=nest_headers())
        res.raise_for_status()
        return res.json()


async def _walk_minutes(a: Place, b: Place) -> float | None:
    try:
        data = await _nest_post("walk-distance", {
            "fromLat": a.location.lat, "fromLng": a.location.lng,
            "toLat": b.location.lat, "toLng": b.location.lng,
        })
        m = data.get("minutes") if isinstance(data, dict) else None
        return float(m) if m is not None else None
    except Exception as e:
        logger.info("도보시간 조회 실패 — error:%s", type(e).__name__)
        return None


async def _nearby_stop_types(p: Place) -> set[str] | None:
    """도착지 반경의 역·정류장 type 합집합. 조회 실패면 None(→ AI 폴백), 역이 없으면 빈 집합."""
    try:
        data = await _nest_post("nearby-transit", {
            "lat": p.location.lat, "lng": p.location.lng, "radius": NEARBY_TRANSIT_RADIUS_M,
        })
    except Exception as e:
        logger.info("근처 역 조회 실패 — error:%s", type(e).__name__)
        return None
    types: set[str] = set()
    for c in data if isinstance(data, list) else []:
        if isinstance(c, dict):
            types.update(c.get("types") or [])
    return types


def _mode_from_stop_types(types: set[str], dist_km: float) -> str | None:
    if types & _RAIL_TYPES:
        return "기차" if dist_km > INTERCITY_KM else "전철"
    if types & _BUS_TYPES:
        return "버스"
    return None


async def _segment_mode(a: Place, b: Place) -> str | None:
    """a→b 구간 수단. None이면 데이터로 못 정한 구간(AI 폴백 대상)."""
    d = haversine_km(a.location.lat, a.location.lng, b.location.lat, b.location.lng)
    if d <= WALK_CONFIRM_KM:
        return "도보"
    if d <= TRANSIT_CONFIRM_KM:
        minutes = await _walk_minutes(a, b)
        if minutes is not None and minutes <= WALK_LIMIT_MIN:
            return "도보"
    # 도착지 자체가 역이면 그 역의 종류가 곧 수단
    own = set(b.types) & (_RAIL_TYPES | _BUS_TYPES)
    if own:
        return _mode_from_stop_types(own, d)
    stop_types = await _nearby_stop_types(b)
    if stop_types is None:
        return None
    return _mode_from_stop_types(stop_types, d)


async def infer_transit_modes(ordered_places: list[Place], use_car: bool = True) -> dict[str, str | None]:
    """정렬된 순서의 구간별 이동수단 — 실제 데이터 우선, 못 정한 구간만 AI 추정.

    estimate_transit_modes와 같은 형식(place_id → 수단, 첫 장소 None)을 반환하고,
    어떤 실패도 정렬을 깨지 않는다(못 정하면 배지만 비운다).
    """
    if len(ordered_places) < 2:
        return {}
    sem = asyncio.Semaphore(_LOOKUP_CONCURRENCY)

    async def run(i: int) -> str | None:
        async with sem:
            try:
                return await _segment_mode(ordered_places[i - 1], ordered_places[i])
            except Exception as e:
                logger.info("구간 이동수단 판단 실패 — error:%s", type(e).__name__)
                return None

    started_at = time.monotonic()
    results = await asyncio.gather(*(run(i) for i in range(1, len(ordered_places))))
    modes: dict[str, str | None] = {ordered_places[0].place_id: None}
    unresolved: list[str] = []
    for place, mode in zip(ordered_places[1:], results):
        modes[place.place_id] = mode
        if mode is None:
            unresolved.append(place.place_id)

    # 근처에 역·정류장이 없는 구간(외곽·자연 명소 등)만 AI 추정으로 채운다
    if unresolved:
        guessed = await estimate_transit_modes(ordered_places, use_car=use_car)
        for pid in unresolved:
            modes[pid] = guessed.get(pid)

    logger.info(
        "이동수단 판단 완료 — 구간:%d 데이터:%d AI폴백:%d %dms",
        len(ordered_places) - 1, len(ordered_places) - 1 - len(unresolved), len(unresolved),
        int((time.monotonic() - started_at) * 1000),
    )
    return modes
