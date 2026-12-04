import asyncio
import json
import logging
import re
import time
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI
from fastapi import HTTPException

from config import settings
from core.llm_errors import QUOTA_MESSAGE, is_quota_error
from core.models import SortRequest, SortResponse, SortedPlace, Place
from core.prompts import sort_prompt
from services.hours_check import Periods, fetch_opening_hours, find_conflicts
from services.route_refine import refine_within_slots
from services.transit_service import infer_transit_modes

logger = logging.getLogger(__name__)

# 허용 시간대 — LLM이 임의 레이블을 만들어내면 거부한다
VALID_TIME_SLOTS = {"오전", "점심", "오후", "저녁", "야간"}

# 일반 작업 모델(config.llm_light_model) — 빠르고 저렴하면서 일정 정렬 정도는 충분히 처리 가능
# max_retries=0 — LangChain 자동 retry(tenacity) 비활성화
# 기본값은 지수 백오프로 2분+ 블로킹되므로 즉시 실패 후 클라이언트가 재시도하도록 함
# thinking_level — 추론 폭주로 인한 타임아웃 방지 (config 주석 참조)
_llm = ChatGoogleGenerativeAI(
    model=settings.llm_light_model,
    google_api_key=settings.gemini_api_key,
    request_timeout=settings.llm_timeout_sort,
    max_retries=0,
    thinking_level=settings.sort_thinking_level,
)


def _serialize_places_for_prompt(places: list[Place]) -> str:
    # LLM이 판단에 필요한 최소 정보만 전달 — 토큰 절약 + 인젝션 표면 축소
    return json.dumps(
        [
            {
                "place_id": p.place_id,
                "name": p.name,
                "types": p.types,
                # 자동생성 종류 — 있으면 식사 자리(점심·저녁)를 이걸로 고른다(정렬 프롬프트 3번)
                **({"category": p.category} if p.category else {}),
                "lat": p.location.lat,
                "lng": p.location.lng,
            }
            for p in places
        ],
        ensure_ascii=False,
    )


def _extract_json(text: str) -> dict:
    """chat_service._extract_json과 동일한 3단계 파싱 — 코드블록·순수JSON·혼합텍스트 대응"""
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


async def sort_places(req: SortRequest) -> SortResponse:
    logger.info("AI 정렬 요청 — date:%s places:%d개", req.date, len(req.places))

    # 영업시간은 정렬과 동시에 받아 둔다 — 검사 때문에 정렬 응답이 늦어지지 않게 (Nest 7일 캐시)
    hours_task = asyncio.create_task(fetch_opening_hours([p.place_id for p in req.places]))

    try:
        # 1. LLM 호출 — 정렬과 시간대 부여를 모두 위임
        chain = sort_prompt | _llm
        prompt_vars = {"date": req.date, "places": _serialize_places_for_prompt(req.places)}
        started_at = time.monotonic()
        try:
            response = await chain.ainvoke(prompt_vars)
            raw = response.text
            parsed = _extract_json(raw)
        except json.JSONDecodeError:
            logger.error("AI 응답 파싱 실패 — date:%s", req.date)
            raise HTTPException(status_code=502, detail="AI 응답 파싱 실패")
        except Exception as e:
            logger.error("AI 정렬 호출 실패 — date:%s error_type:%s detail:%s", req.date, type(e).__name__, e)
            detail = QUOTA_MESSAGE if is_quota_error(e) else "AI 정렬 호출 실패"
            raise HTTPException(status_code=502, detail=detail)
        llm_ms = int((time.monotonic() - started_at) * 1000)

        # 2. 가드레일 — LLM 응답이 입력과 정합한지 검증
        sorted_places = _parse_sorted(parsed, req.places)
        logger.info("AI 정렬 완료 — date:%s places:%d개 llm:%dms", req.date, len(sorted_places), llm_ms)

        # 2-1. 시간대 ↔ 영업시간 검사 — 위반이 있으면 사유를 붙여 한 번만 다시 정하게 한다
        sorted_places = await _repair_hours(req, prompt_vars, raw, sorted_places, await hours_task)
    finally:
        # 실패·클라이언트 연결 종료(CancelledError) 어느 경로든 영업시간 조회를 남겨 두지 않는다
        if not hours_task.done():
            hours_task.cancel()

    # 2-2. 같은 시간대 안 순서를 이동거리 기준으로 보정 — 시간대·역 위치는 AI 결정을 유지
    sorted_places, saved_km = refine_within_slots(sorted_places)
    if saved_km > 0:
        logger.info("시간대 내 순서 보정 — 이동거리 %.1fkm 단축", saved_km)

    # 3. 이동수단 — 거리·실제 도보시간·도착지 근처 역 종류로 정하고, 못 정한 구간만 AI 추정
    # 실패해도 빈 값이 와서 배지만 누락되고 정렬은 그대로 반환된다 (transit_service가 예외를 흡수)
    ordered = [sp.place for sp in sorted_places]
    modes = await infer_transit_modes(ordered, use_car=req.use_car)
    for sp in sorted_places:
        sp.transit_mode = modes.get(sp.place.place_id)

    return SortResponse(places=sorted_places)


async def _repair_hours(
    req: SortRequest,
    prompt_vars: dict[str, str],
    first_raw: str,
    sorted_places: list[SortedPlace],
    hours: dict[str, Periods | None],
) -> list[SortedPlace]:
    """영업시간 위반이 있으면 LLM에게 사유를 주고 한 번만 다시 정렬시킨다.

    수선 결과는 원본보다 위반이 적을 때만 쓴다. 수선이 가드레일에 걸리거나 호출이 실패해도 원본은 이미
    검증을 통과했으므로 그대로 돌려준다 — 개선 시도가 사용자 요청을 실패시키면 안 된다.
    위반이 남으면 화면이 같은 기준으로 경고를 띄운다(클라이언트 hoursConflict).
    """
    conflicts = find_conflicts(sorted_places, req.date, hours)
    if not conflicts:
        return sorted_places

    # 지시(system)와 장소 데이터(human)를 나눈다 — 장소명은 외부(Google)·사용자 데이터라 지시로 읽히면 안 된다 (security.md)
    instruction = SystemMessage(content=(
        "직전 정렬에서 일부 장소를 문 닫는 시간대에 배정했다. 다음 메시지의 위반 목록(데이터)을 보고, 해당 장소를 영업 중인 "
        "시간대로 옮겨 처음과 같은 JSON 형식으로 다시 정렬하라. 모든 place_id를 정확히 한 번, 허용된 time_slot만 쓴다."
    ))
    violations = HumanMessage(content=json.dumps(
        [{"place_id": sp.place.place_id, "name": sp.place.name, "time_slot": sp.time_slot, "reason": reason}
         for sp, reason in conflicts],
        ensure_ascii=False,
    ))
    try:
        messages = sort_prompt.format_messages(**prompt_vars) + [AIMessage(content=first_raw), instruction, violations]
        response = await _llm.ainvoke(messages)
        repaired = _parse_sorted(_extract_json(response.text), req.places)
    except (HTTPException, json.JSONDecodeError) as e:
        logger.info("영업시간 재정렬 결과 거부 — 원본 유지 reason:%s", getattr(e, "detail", type(e).__name__))
        return sorted_places
    except Exception as e:
        logger.info("영업시간 재정렬 호출 실패 — 원본 유지 error:%s", type(e).__name__)
        return sorted_places

    remaining = find_conflicts(repaired, req.date, hours)
    logger.info("영업시간 재정렬 — date:%s 위반 %d곳 → %d곳", req.date, len(conflicts), len(remaining))
    return repaired if len(remaining) < len(conflicts) else sorted_places


def _parse_sorted(parsed: object, places: list[Place]) -> list[SortedPlace]:
    """LLM 응답을 입력과 대조해 정렬 결과로 만든다 — 환각·중복·누락·잘못된 시간대는 502로 거부"""
    if not isinstance(parsed, dict) or "places" not in parsed or not isinstance(parsed["places"], list):
        raise HTTPException(status_code=502, detail="AI 응답 형식이 올바르지 않습니다")

    place_by_id: dict[str, Place] = {p.place_id: p for p in places}
    seen_ids: set[str] = set()
    sorted_places: list[SortedPlace] = []

    for item in parsed["places"]:
        if not isinstance(item, dict):
            raise HTTPException(status_code=502, detail="AI 응답 항목 형식 오류")
        pid = item.get("place_id")
        slot = item.get("time_slot")

        # LLM이 입력에 없는 place_id를 만들어냈거나, 중복 반환했을 때 거부
        if pid not in place_by_id:
            raise HTTPException(status_code=502, detail=f"AI가 알 수 없는 place_id 반환: {pid}")
        if pid in seen_ids:
            raise HTTPException(status_code=502, detail=f"AI 응답에 중복 place_id: {pid}")

        # 시간대 레이블이 허용 집합 밖이면 거부
        if slot not in VALID_TIME_SLOTS:
            raise HTTPException(status_code=502, detail=f"AI가 잘못된 time_slot 반환: {slot}")

        sorted_places.append(SortedPlace(place=place_by_id[pid], time_slot=slot))
        seen_ids.add(pid)

    # LLM이 일부 장소를 누락했으면 거부 — 사용자 입력 유실 방지
    missing = set(place_by_id.keys()) - seen_ids
    if missing:
        raise HTTPException(status_code=502, detail=f"AI 응답에서 누락된 장소: {len(missing)}개")
    return sorted_places
