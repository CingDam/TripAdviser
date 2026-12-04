import json
import logging
import re
import time

from fastapi import HTTPException
from pydantic import ValidationError
from langchain_google_genai import ChatGoogleGenerativeAI

from config import settings
from langchain_core.messages import AIMessage, HumanMessage

from core.city_coords import CITY_COORDS
from core.llm_errors import user_message
from core.models import (
    ChatAction, ChatRequest, ChatResponse,
    GenerateRequest, GenerateResponse,
    SelectTransitRequest, SelectTransitResponse,
)
from core.prompts import chat_prompt, generate_prompt
from services.day_selector import apply_to_days

# 허용 카테고리 집합 — 프롬프트 규칙과 동기화
ALLOWED_CATEGORIES = {"관광지", "식당", "카페", "쇼핑", "자연", "문화", "교통"}


def _validate_and_fix_day_plan(dp: dict, date: str) -> dict:
    """날짜별 장소 목록의 카테고리를 검증하고 허용값 외 항목을 제거한다."""
    places = dp.get("places", [])
    valid_places = []
    for place in places:
        # 이름 없는 후보는 버린다 — 하나 때문에 응답 검증에서 일정 전체가 실패하지 않게
        if not isinstance(place, dict) or not str(place.get("name") or "").strip():
            continue
        cat = str(place.get("category", "")).strip()
        if cat not in ALLOWED_CATEGORIES:
            # 허용 카테고리가 아닌 장소는 기본값으로 교정 — 완전 제거 시 날짜 전체가 비어 오류 발생
            place = dict(place)
            place["category"] = "관광지"
        valid_places.append(place)

    # 식당 2곳·카페 1곳 최소 조건 확인 — 부족하면 경고 로그만 (LLM 재호출 비용 대신 허용)
    restaurant_count = sum(1 for p in valid_places if p.get("category") == "식당")
    cafe_count = sum(1 for p in valid_places if p.get("category") == "카페")
    if restaurant_count < 2 or cafe_count < 1:
        logger.warning(
            "날짜 %s 최소 조건 미달 — 식당:%d개(최소2) 카페:%d개(최소1)",
            date, restaurant_count, cafe_count,
        )

    dp = dict(dp)
    dp["places"] = valid_places
    return dp

logger = logging.getLogger(__name__)

# 날짜별 도시 값의 괄호 묶음 — '오사카 (오사카 성, 우메다)'의 지정 장소 부분
_PAREN_RE = re.compile(r"\([^)]*\)")

# 응답 검증 실패 로그에 남길 칸 수 — 후보가 40곳 넘게 같은 이유로 걸리면 로그가 길어진다
VALIDATION_LOG_MAX = 5

# 도우미용·자동생성용 — Gemini 3은 temperature를 받지 않아(고정 샘플링) 따로 두지 않는다
# max_retries=0 — LangChain 자동 retry(tenacity) 비활성화, 타임아웃 시 즉시 502 반환
_chat_llm = ChatGoogleGenerativeAI(
    model=settings.llm_light_model,
    google_api_key=settings.gemini_api_key,
    request_timeout=settings.llm_timeout_chat,
    max_retries=0,
)

# 자동생성 — 다날짜를 한 번에 만들어 대화보다 타임아웃을 넉넉히
_gen_llm = ChatGoogleGenerativeAI(
    model=settings.llm_light_model,
    google_api_key=settings.gemini_api_key,
    request_timeout=settings.llm_timeout_generate,
    max_retries=0,
)


def _extract_json(text: str) -> dict:
    """Gemini 응답에서 JSON을 추출한다.

    1순위: 코드블록(```json ... ```) 내부
    2순위: 응답 전체가 JSON
    3순위: 첫 번째 { ~ 마지막 } 사이를 잘라서 파싱 — 설명 텍스트가 섞인 응답 대응
    """
    cleaned = text.strip()

    # 코드블록 추출
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", cleaned, re.DOTALL)
    if fence:
        return json.loads(fence.group(1))

    # 전체가 JSON인 경우
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # 설명 텍스트가 앞뒤에 섞인 경우 — 첫 { 부터 마지막 } 까지 잘라냄
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        return json.loads(cleaned[start:end + 1])

    raise json.JSONDecodeError("JSON을 찾을 수 없음", cleaned, 0)


def _format_nearby_context(nearby_places: list, category: str) -> str:
    """실시간 근처 장소 목록을 프롬프트 컨텍스트 문자열로 변환한다.

    nearby_places가 있으면 AI가 이 목록 중에서 추천하도록 유도 —
    Gemini 학습 데이터 대신 실제 영업 중인 장소 기반 추천 가능.
    """
    if not nearby_places:
        return ""
    lines = [f"## 현재 위치 주변 실제 {category} 목록 (Google Places 실시간 데이터)"]
    lines.append("아래 장소들은 현재 일정 위치 근처의 실제 영업 중인 장소입니다. 추천 시 이 목록을 우선 활용하세요.\n")
    for p in nearby_places:
        rating_str = f" ⭐{p.rating}" if p.rating else ""
        reviews_str = f" ({p.user_ratings_total}개 리뷰)" if p.user_ratings_total else ""
        price_map = {1: "저렴", 2: "보통", 3: "비쌈", 4: "매우 비쌈"}
        price_str = f" [{price_map.get(p.price_level, '')}]" if p.price_level else ""
        lines.append(f"- {p.name}{rating_str}{reviews_str}{price_str} — {p.formatted_address}")
    return "\n".join(lines) + "\n\n"


def _place_name(p: object) -> str:
    """ChatDayPlan.places 항목은 str 또는 ChatPlaceBrief — 이름만 추출."""
    if isinstance(p, str):
        return p
    return getattr(p, "name", "") or ""


# 마지막날 출국 시각 경계 — 이른 출국일수록 가용시간이 짧아 장소를 적게 채운다
_DEPART_EARLY_HHMM = 11   # 이 시각 이전 출국 → 공항 이동만, 장소 거의 없음
_DEPART_MID_HHMM = 15     # 이 시각 이전 출국 → 오전 1~2곳만


def _hhmm_to_hour(time_str: str | None) -> int | None:
    """\"HH:mm\" → 시(hour) 정수. 형식이 어긋나면 None."""
    if not time_str or ":" not in time_str:
        return None
    try:
        return int(time_str.split(":", 1)[0])
    except ValueError:
        return None


def _arrival_label(arrival_time: str | None) -> str:
    """첫날 도착 시각 → 가용시간 라벨. 시각 없으면 빈 문자열."""
    if not arrival_time:
        return ""
    return f" (현지 {arrival_time} 도착 — 오후 반나절만 관광 가능)"


def _departure_label(departure_time: str | None) -> str:
    """마지막날 출국 시각 → 귀국일 가용시간 라벨. 시각 없으면 빈 문자열.

    출국 시각이 이를수록 채울 수 있는 장소가 적다 — 차등 안내로 AI가 과밀을 피하게 한다.
    """
    hour = _hhmm_to_hour(departure_time)
    if hour is None:
        return ""
    if hour < _DEPART_EARLY_HHMM:
        return f" (귀국일 — {departure_time} 출국, 공항 이동만 · 관광 장소 넣지 않음)"
    if hour < _DEPART_MID_HHMM:
        return f" (귀국일 — {departure_time} 출국, 오전 1~2곳만)"
    return f" (귀국일 — {departure_time} 출국, 오전·점심 3~4곳만)"


def _format_day_plans(day_plans: list) -> str:
    if not day_plans:
        return "아직 일정이 없습니다."
    lines: list[str] = []
    last_idx = len(day_plans) - 1
    for i, dp in enumerate(day_plans):
        names = [_place_name(p) for p in dp.places]
        place_str = ", ".join(n for n in names if n) if names else "장소 없음"
        # 첫날·마지막날에 시각 신호가 붙어 있으면 가용시간 라벨을 덧붙인다 (당일치기 제외)
        time_label = ""
        if last_idx > 0:
            if i == 0:
                time_label = _arrival_label(getattr(dp, "arrival_time", None))
            elif i == last_idx:
                time_label = _departure_label(getattr(dp, "departure_time", None))
        lines.append(f"- {dp.date}{time_label}: {place_str}")
    return "\n".join(lines)


def _format_trip_duration(day_plans: list) -> str:
    # 날짜 수로 여행 기간 문자열 생성 — 예: "3일 (2025-06-01 ~ 2025-06-03)"
    if not day_plans:
        return "미정"
    n = len(day_plans)
    start = day_plans[0].date
    end = day_plans[-1].date
    nights = n - 1
    return f"{nights}박{n}일 ({start} ~ {end})"


def _collect_existing_places(day_plans: list) -> str:
    # 현재 일정의 모든 장소명을 수집 — 중복 추천 방지용
    places: list[str] = []
    for dp in day_plans:
        for p in dp.places:
            name = _place_name(p)
            if name:
                places.append(name)
    if not places:
        return "없음"
    return ", ".join(places)


def _build_history_messages(history: list) -> list:
    # 이전 대화를 LangChain 메시지 객체로 변환 — system 프롬프트 뒤에 삽입
    msgs = []
    for turn in history:
        if turn.role == "user":
            msgs.append(HumanMessage(content=turn.text[:500]))
        elif turn.role == "ai":
            msgs.append(AIMessage(content=turn.text[:1000]))
    return msgs


def _extract_conversation_city(history: list) -> str:
    """히스토리에서 가장 최근 언급된 도시를 반환한다.

    1순위: context.city 메타데이터 (클라이언트가 명시적으로 지정한 경우)
    2순위: 사용자 메시지 텍스트에서 도시명 직접 탐색 — context 없어도 도시 전환 감지
    """
    for turn in reversed(history):
        ctx = getattr(turn, "context", None)
        if ctx and getattr(ctx, "city", ""):
            return ctx.city

    # 텍스트 기반 폴백 — 최근 사용자 메시지에서 도시명 탐색
    for turn in reversed(history):
        if getattr(turn, "role", "") != "user":
            continue
        text = getattr(turn, "text", "") or ""
        for city_name in CITY_COORDS:
            if city_name in text:
                return city_name
    return ""


def _extract_follow_ups(parsed: dict) -> list[str]:
    """JSON 응답에서 follow_ups 배열을 추출·검증한다."""
    raw = parsed.get("follow_ups", [])
    if not isinstance(raw, list):
        return []
    result = [str(item).strip() for item in raw if isinstance(item, str) and str(item).strip()]
    return result[:3]  # 최대 3개


def _normalize_action_places(places: list) -> list[dict[str, str | None]]:
    normalized: list[dict[str, str | None]] = []
    for place in places:
        if isinstance(place, str):
            name = place.strip()
            if name:
                normalized.append({"name": name, "category": None})
        elif isinstance(place, dict):
            name = str(place.get("name", "")).strip()
            category = place.get("category")
            if name:
                normalized.append({
                    "name": name,
                    "category": str(category).strip() if category else None,
                })
    return normalized


async def chat(req: ChatRequest) -> ChatResponse:
    conversation_city = _extract_conversation_city(req.history)
    logger.info("채팅 요청 — city:%s conv_city:%s message_len:%d history:%d턴",
                req.city, conversation_city or "없음", len(req.message), len(req.history))

    # 히스토리를 포함한 메시지 목록 구성
    history_msgs = _build_history_messages(req.history)
    prompt_msgs = await chat_prompt.aformat_messages(
        city=req.city,
        conversation_city=conversation_city if conversation_city else f"{req.city} (현재 여행지와 동일)",
        trip_duration=_format_trip_duration(req.day_plans),
        day_plans=_format_day_plans(req.day_plans),
        existing_places=_collect_existing_places(req.day_plans),
        nearby_context=_format_nearby_context(req.nearby_places, req.nearby_category),
        message=req.message,
    )
    # system 메시지 뒤, 현재 human 메시지 앞에 이전 대화 삽입
    all_msgs = prompt_msgs[:-1] + history_msgs + prompt_msgs[-1:]

    started_at = time.monotonic()
    try:
        response = await _chat_llm.ainvoke(all_msgs)
        raw = response.text
    except Exception as e:
        # 사용자에겐 사유별 안내만, 본문은 서버 로그에만 기록 (크레딧 소진 등 식별용)
        logger.error("채팅 LLM 호출 실패 — city:%s error_type:%s detail:%s", req.city, type(e).__name__, e)
        raise HTTPException(status_code=502, detail=user_message(e))

    ms = int((time.monotonic() - started_at) * 1000)

    # JSON 응답 파싱 시도 — action 또는 follow_ups 추출
    try:
        parsed = _extract_json(raw.strip())
        if isinstance(parsed, dict) and "reply" in parsed:
            reply = str(parsed.get("reply", "")).strip()
            if not reply:
                raise ValueError("reply 필드가 비어있음")

            follow_ups = _extract_follow_ups(parsed)

            # action이 있는 경우 — 장소 추가 제안
            if "action" in parsed:
                raw_places = parsed["action"].get("places", []) if isinstance(parsed.get("action"), dict) else []
                normalized_places = _normalize_action_places(raw_places)
                for p in normalized_places:
                    if p.get("category") and p["category"] not in ALLOWED_CATEGORIES:
                        p["category"] = None
                normalized_places = normalized_places[:12]
                action = ChatAction(places=normalized_places) if normalized_places else None
                logger.info("채팅 action 응답 — city:%s places:%d개 llm:%dms", req.city, len(normalized_places), ms)
                return ChatResponse(reply=reply, action=action, follow_ups=follow_ups)

            # action 없이 follow_ups만 있는 경우 — 일반 텍스트 응답
            logger.info("채팅 완료 (JSON) — city:%s follow_ups:%d개 llm:%dms", req.city, len(follow_ups), ms)
            return ChatResponse(reply=reply, follow_ups=follow_ups)
    except (json.JSONDecodeError, ValueError, Exception):
        # JSON 파싱 실패 = 일반 텍스트 응답으로 fallback — 정상 경로
        pass

    logger.info("채팅 완료 — city:%s llm:%dms", req.city, ms)
    return ChatResponse(reply=raw.strip())


def _format_day_cities(
    dates: list[str],
    day_cities: dict[str, str],
    default_city: str,
    arrival_time: str | None = None,
    departure_time: str | None = None,
) -> str:
    """날짜별 도시 매핑을 프롬프트 텍스트로 변환한다.

    day_cities가 비어 있으면 모든 날짜를 default_city로 채운다.
    일부 날짜만 지정된 경우 나머지는 default_city 폴백.
    _skip 값은 "이동/귀국일 (장소 없음)" 으로 변환 — generate_prompt가 빈 places 반환하도록 유도.
    첫날 도착 시각·마지막날 출국 시각이 있으면 가용시간 라벨을 덧붙여 장소 수를 차등시킨다.
    """
    last_idx = len(dates) - 1
    lines = []
    for i, date in enumerate(dates):
        city = day_cities.get(date, "").strip() or default_city
        if city == "_skip":
            lines.append(f"- {date}: 이동/귀국일 (관광 없음 — 이 날은 places를 빈 배열로 반환)")
            continue
        # 첫날·마지막날 가용시간 라벨 — 당일치기(날짜 1개)에는 적용 안 함
        time_label = ""
        if last_idx > 0:
            if i == 0:
                time_label = _arrival_label(arrival_time)
            elif i == last_idx:
                time_label = _departure_label(departure_time)
        lines.append(f"- {date}: {city}{time_label}")
    return "\n".join(lines)


async def select_transit(req: SelectTransitRequest) -> SelectTransitResponse:
    """두 장소 사이 이동에 가장 적합한 교통 거점을 후보 중에서 선택한다."""
    candidates_text = "\n".join(
        f"- {c.name} ({c.formatted_address})" for c in req.candidates
    )
    prompt = (
        f"출발 장소: {req.from_place}\n"
        f"도착 장소: {req.to_place}\n\n"
        f"아래 교통 거점 후보 중 이 이동 구간에 가장 적합한 역·터미널·정류장 하나를 선택해라.\n"
        f"동선상 중간에 위치하고 두 장소 모두 접근하기 편한 곳을 고른다.\n\n"
        f"후보:\n{candidates_text}\n\n"
        f"응답은 반드시 아래 JSON 형식으로만 반환한다 (설명 없이 순수 JSON):\n"
        f'{{\"name\": \"선택한 역/터미널 이름\"}}'
    )

    candidate_names = [c.name for c in req.candidates]
    started_at = time.monotonic()
    try:
        response = await _gen_llm.ainvoke(prompt)
        raw = response.text
        parsed = _extract_json(raw)
        name = str(parsed.get("name", "")).strip()
        if not name:
            raise ValueError("name 필드가 비어있음")
        # Gemini가 후보 목록에 없는 역명을 만들어낼 수 있으므로 정확 일치 검증
        # 실패 시 첫 번째 후보로 fallback
        if name not in candidate_names:
            logger.warning("transit 선택 결과가 후보에 없음 — selected:%s candidates:%s", name, candidate_names)
            name = candidate_names[0]
    except Exception as e:
        logger.error("transit 선택 실패 — from:%s to:%s error:%s", req.from_place, req.to_place, type(e).__name__)
        name = candidate_names[0]

    ms = int((time.monotonic() - started_at) * 1000)
    logger.info("transit 선택 완료 — from:%s to:%s selected:%s llm:%dms", req.from_place, req.to_place, name, ms)
    return SelectTransitResponse(name=name)


def _must_by_date(req: GenerateRequest) -> dict[str, list[str]]:
    # 날짜 무관 필수 방문 + 그 날짜에 괄호로 지정한 장소('오사카 (오사카 성, 우메다)')
    out: dict[str, list[str]] = {}
    for date in req.dates:
        # 괄호가 여럿일 수 있다('오사카 (A) → 교토 (B)') — 괄호마다 따로 읽는다
        pinned = [n.strip() for group in re.findall(r"\(([^)]*)\)", req.day_cities.get(date, ""))
                  for n in group.split(",") if n.strip()]
        out[date] = list(req.must_visit) + pinned
    return out


def _move_dates(req: GenerateRequest) -> set[str]:
    """도시를 옮기는 날 — 전날과 도시가 다르거나, 하루 안에서 도시가 바뀌는 날(교토→오사카).

    이 날만 교통 거점(역·터미널)이 동선의 뼈대라 서버가 장소를 다시 고르지 않는다(day_selector.apply_to_days).
    한 도시 여행(day_cities 없음)이면 비어 있다. 첫날은 req.city와 비교하지 않는다 —
    req.city가 '교토·오사카'처럼 묶음 이름일 수 있어 첫날을 이동일로 잘못 잡는다(도착일은 _fixed_dates가 맡는다)
    """
    moves: set[str] = set()
    prev: str | None = None
    for d in req.dates:
        # 괄호 묶음(그 날 지정 장소)을 지운 뒤 본다 — '교토 (A) → 오사카'처럼 괄호 뒤에 화살표가 올 수 있다
        city = _PAREN_RE.sub("", req.day_cities.get(d, "")).strip()
        if not city or city == "_skip":
            continue
        if "→" in city or (prev is not None and city != prev):
            moves.add(d)
        prev = city.split("→")[-1].strip()
    return moves


def _fixed_dates(req: GenerateRequest, skip_dates: set[str]) -> set[str]:
    # 가용 시간이 규칙으로 정해진 날(반나절·귀국일) — _format_day_cities가 라벨을 붙이는 날과 같다
    fixed = set(skip_dates)
    if len(req.dates) > 1:
        if req.arrival_time:
            fixed.add(req.dates[0])
        if _hhmm_to_hour(req.departure_time) is not None:
            fixed.add(req.dates[-1])
    return fixed


async def generate(req: GenerateRequest) -> GenerateResponse:
    logger.info("일정 자동생성 요청 — city:%s days:%d day_cities:%d개",
                req.city, len(req.dates), len(req.day_cities))

    day_cities_text = _format_day_cities(
        req.dates, req.day_cities, req.city, req.arrival_time, req.departure_time,
    )
    # 사용자가 꼭 가고 싶다고 한 장소 — 비면 '없음'으로 표기해 프롬프트 변수 누락 방지
    must_visit_text = ", ".join(req.must_visit) if req.must_visit else "없음"
    # 예산 — 지정되면 "1인 N박M일 합계" 맥락과 함께 전달. 없으면 "제한 없음"으로 제약 해제
    budget_text = (
        f"{req.budget_krw:,}원 (전체 일정 1인 합계, 항공·숙박 제외)"
        if req.budget_krw else "제한 없음"
    )

    chain = generate_prompt | _gen_llm
    started_at = time.monotonic()
    try:
        response = await chain.ainvoke({
            "city": req.city,
            "hotel_name": req.hotel_name or "미설정",
            "dates": ", ".join(req.dates),
            "day_cities_text": day_cities_text,
            "style": req.style or "제한 없음",
            "must_visit_text": must_visit_text,
            "budget_text": budget_text,
        })
        raw = response.text
        parsed = _extract_json(raw)
    except json.JSONDecodeError:
        logger.error("일정 생성 파싱 실패 — city:%s", req.city)
        raise HTTPException(status_code=502, detail="AI 응답 파싱 실패")
    except Exception as e:
        logger.error("일정 생성 LLM 호출 실패 — city:%s error_type:%s detail:%s", req.city, type(e).__name__, e)
        raise HTTPException(status_code=502, detail=user_message(e))

    ms = int((time.monotonic() - started_at) * 1000)

    # 가드레일 — 응답 구조 검증
    if not isinstance(parsed, dict) or "day_plans" not in parsed:
        raise HTTPException(status_code=502, detail="AI 응답 형식이 올바르지 않습니다")

    date_set = set(req.dates)

    # extra date 제거 — 요청에 없는 날짜는 버림
    filtered_day_plans = [
        dp for dp in parsed["day_plans"]
        if isinstance(dp, dict) and dp.get("date") in date_set
    ]

    # skip day는 빈 places가 정상 — _skip으로 지정된 날짜는 검증 제외
    skip_dates = {d for d, c in req.day_cities.items() if c == "_skip"}
    # 이른 출국(11시 이전) 마지막날도 빈 배열이 정상 — 프롬프트가 빈 배열을 반환하도록 지시했으므로
    # empty_dates 검증에서 제외한다. 안 그러면 "장소 없는 날짜" 502로 거부됨
    depart_hour = _hhmm_to_hour(req.departure_time)
    if depart_hour is not None and depart_hour < _DEPART_EARLY_HHMM and req.dates:
        skip_dates.add(req.dates[-1])
    empty_dates = [dp["date"] for dp in filtered_day_plans if not dp.get("places") and dp["date"] not in skip_dates]
    if empty_dates:
        raise HTTPException(status_code=502, detail=f"AI 응답에서 장소가 없는 날짜: {len(empty_dates)}개")

    # 누락 날짜 검증
    returned_dates = {dp["date"] for dp in filtered_day_plans}
    missing = date_set - returned_dates
    if missing:
        raise HTTPException(status_code=502, detail=f"AI 응답에서 누락된 날짜: {len(missing)}개")

    # 날짜별 중복 장소명 제거 + 카테고리 검증
    cleaned_day_plans = []
    for dp in filtered_day_plans:
        # 중복 장소명 제거
        seen: set[str] = set()
        deduped = []
        for place in dp.get("places", []):
            key = str(place.get("name", "")).strip().lower()
            if key and key not in seen:
                seen.add(key)
                deduped.append(place)
        dp = dict(dp)
        dp["places"] = deduped
        # 카테고리 검증 + 식당·카페 최소 조건 확인
        dp = _validate_and_fix_day_plan(dp, dp["date"])
        cleaned_day_plans.append(dp)

    # 하루 장소 수는 여기서 정한다 — LLM은 후보만 주고, 시간 예산 안에서 점수순으로 고른다
    parsed["day_plans"] = apply_to_days(
        cleaned_day_plans, req.pace, _must_by_date(req), _fixed_dates(req, skip_dates), _move_dates(req),
    )

    # budget_estimate 정리 — 예산 미지정이면 LLM이 넣었어도 버리고, 지정이면 over_budget을
    # 서버에서 실제 금액으로 재판정한다(LLM의 over_budget 자기보고를 신뢰하지 않음)
    if req.budget_krw and isinstance(parsed.get("budget_estimate"), dict):
        est = parsed["budget_estimate"]
        total = est.get("estimated_total_krw")
        if isinstance(total, (int, float)) and total >= 0:
            est["estimated_total_krw"] = int(total)
            est["over_budget"] = int(total) > req.budget_krw
        else:
            parsed["budget_estimate"] = None
    else:
        parsed["budget_estimate"] = None

    logger.info("일정 생성 완료 — city:%s days:%d llm:%dms", req.city, len(filtered_day_plans), ms)
    for dp in parsed["day_plans"]:
        logger.info("  날짜:%s city:%s 장소수:%d 예비:%d", dp.get("date"), dp.get("city", "없음"),
                    len(dp.get("places", [])), len(dp.get("reserves", [])))

    try:
        return GenerateResponse(**parsed)
    except ValidationError as e:
        # 어느 칸에서 걸렸는지만 남긴다(값은 남기지 않는다) — 예전엔 형식만 남아 원인을 알 수 없었다
        fields = [f"{'.'.join(map(str, err['loc']))}:{err['type']}" for err in e.errors()[:VALIDATION_LOG_MAX]]
        logger.error("일정 생성 응답 변환 실패 — error_type:ValidationError fields:%s", fields)
        raise HTTPException(status_code=502, detail="AI 응답 변환 실패")
    except Exception as e:
        logger.error("일정 생성 응답 변환 실패 — error_type:%s", type(e).__name__)
        raise HTTPException(status_code=502, detail="AI 응답 변환 실패")
