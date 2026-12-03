"""정렬 결과의 시간대 ↔ 영업시간 검사 — 코드로 판정하는 제약(TREK·WorldTravel류 결정적 검사)

AI가 붙인 시간대에 그 장소가 문을 닫으면 위반으로 본다. 판정 기준은 클라이언트
`client/src/utils/openingHours.ts`의 `hoursConflict`와 같다 — 화면 경고와 서버 검사가 어긋나지 않게.
영업시간은 Nest가 7일 캐시한 값을 쓴다(Place Details Enterprise 과금이라 직접 부르지 않는다).
"""
import logging
from datetime import date

import httpx

from config import nest_headers, settings
from core.geo import is_hub
from core.models import SortedPlace

logger = logging.getLogger(__name__)

DAY_MIN = 24 * 60
WEEK_MIN = 7 * DAY_MIN
# 시간대 → 그 시간대를 대표하는 구간(분). 한 순간이라도 겹치게 열려 있으면 영업 중으로 본다 (클라이언트와 동일)
SLOT_WINDOWS: dict[str, tuple[int, int]] = {
    "오전": (9 * 60, 12 * 60),
    "점심": (12 * 60, 14 * 60),
    "오후": (14 * 60, 18 * 60),
    "저녁": (18 * 60, 21 * 60),
    "야간": (21 * 60, 24 * 60),
}
DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"]
# Nest 영업시간 조회 상한 — 정렬과 동시에 돌므로 LLM 정렬보다 오래 붙잡지 않는다
_HOURS_TIMEOUT_S = 10.0

Periods = list[dict]


def _week_min(point: dict) -> int:
    return point.get("day", 0) * DAY_MIN + point.get("hour", 0) * 60 + point.get("minute", 0)


def _week_intervals(periods: Periods) -> list[tuple[int, int]]:
    """영업 구간을 주 단위 분으로 펼친다 — 자정을 넘기는 구간은 다음 주로 이어 붙인다"""
    out: list[tuple[int, int]] = []
    for p in periods:
        if not p.get("close"):
            return [(0, WEEK_MIN * 2)]  # 24시간 영업
        start = _week_min(p["open"])
        end = _week_min(p["close"])
        if end <= start:
            end += WEEK_MIN
        out.append((start, end))
        # 주 끝을 넘어간 구간은 주 시작에서도 겹칠 수 있게 한 주 앞당긴 사본을 둔다
        if end > WEEK_MIN:
            out.append((start - WEEK_MIN, end - WEEK_MIN))
    return out


def _hours_on(periods: Periods, weekday: int) -> str | None:
    today = [p for p in periods if p["open"].get("day", 0) == weekday]
    if not today:
        return None

    def fmt(pt: dict) -> str:
        return f"{pt.get('hour', 0):02d}:{pt.get('minute', 0):02d}"

    return ", ".join(f"{fmt(p['open'])}–{fmt(p['close'])}" if p.get("close") else "24시간" for p in today)


def hours_conflict(periods: Periods | None, date_str: str, slot: str | None) -> str | None:
    """충돌이면 사유 문구, 아니면 None. 영업시간 정보가 없거나 모르는 시간대면 판단하지 않는다"""
    if not periods or not slot or slot not in SLOT_WINDOWS:
        return None
    try:
        # 요일 0=일요일 (Places periods 기준) — Python weekday()는 월요일이 0이라 한 칸 민다
        weekday = (date.fromisoformat(date_str).weekday() + 1) % 7
    except ValueError:
        return None

    s, e = SLOT_WINDOWS[slot]
    win_start, win_end = weekday * DAY_MIN + s, weekday * DAY_MIN + e
    if any(a < win_end and b > win_start for a, b in _week_intervals(periods)):
        return None

    today = _hours_on(periods, weekday)
    return f"{slot}엔 영업하지 않음 · {DAY_NAMES[weekday]}요일 {today}" if today else f"{DAY_NAMES[weekday]}요일 휴무"


def find_conflicts(places: list[SortedPlace], date_str: str, hours: dict[str, Periods | None]) -> list[tuple[SortedPlace, str]]:
    """시간대가 영업시간과 어긋나는 장소와 사유.

    교통 거점은 시간대가 인접 장소를 따라가는 앵커라 영업시간으로 판단하지 않는다 (sort 프롬프트 규칙 7)
    """
    out: list[tuple[SortedPlace, str]] = []
    for sp in places:
        if is_hub(sp.place.types):
            continue
        reason = hours_conflict(hours.get(sp.place.place_id), date_str, sp.time_slot)
        if reason:
            out.append((sp, reason))
    return out


async def fetch_opening_hours(place_ids: list[str]) -> dict[str, Periods | None]:
    """Nest에서 영업시간을 받는다. 실패하면 빈 dict — 검사를 건너뛸 뿐 정렬은 막지 않는다"""
    if not place_ids:
        return {}
    try:
        async with httpx.AsyncClient(timeout=_HOURS_TIMEOUT_S) as client:
            res = await client.post(
                f"{settings.nest_url}/api/place-search/opening-hours",
                json={"placeIds": place_ids},
                headers=nest_headers(),
            )
            res.raise_for_status()
            data = res.json()
            return data if isinstance(data, dict) else {}
    except Exception as e:
        logger.info("영업시간 조회 실패 — 검사 생략 error:%s", type(e).__name__)
        return {}
