"""정렬 시간대 ↔ 영업시간 검사와 한 번의 수선

판정(hours_conflict)은 순수 로직이라 결과를 고정하고, 수선은 LLM을 모킹해
"수선이 나을 때만 쓰고, 실패해도 원본을 지킨다"는 가드만 검증한다.
"""
import json
from unittest.mock import AsyncMock, patch

import pytest
from langchain_core.messages import AIMessage

from core.models import Location, Place, SortedPlace, SortRequest
from services import sort_service
from services.hours_check import find_conflicts, hours_conflict

# 2026-12-08은 화요일(요일 2)
TUESDAY = "2026-12-08"
SUNDAY = "2026-12-06"


def period(day: int, oh: int, ch: int, close_day: int | None = None) -> dict:
    return {
        "open": {"day": day, "hour": oh, "minute": 0},
        "close": {"day": day if close_day is None else close_day, "hour": ch, "minute": 0},
    }


def make_place(place_id: str, types: list[str] | None = None) -> Place:
    return Place(
        place_id=place_id, name=f"장소{place_id[-1]}", formatted_address="주소",
        location=Location(lat=35.0, lng=139.0), types=types or ["restaurant"],
    )


# ── 판정 ─────────────────────────────────────────────────────────────────────

class TestHoursConflict:
    def test_open_during_slot_is_fine(self):
        assert hours_conflict([period(2, 11, 15)], TUESDAY, "점심") is None

    def test_closed_during_slot_returns_reason(self):
        reason = hours_conflict([period(2, 17, 22)], TUESDAY, "점심")
        assert reason is not None and "화요일 17:00–22:00" in reason

    def test_closed_day_returns_holiday(self):
        """그 요일에 영업 구간이 없으면 휴무"""
        assert hours_conflict([period(3, 9, 18)], TUESDAY, "오전") == "화요일 휴무"

    def test_sunday_uses_day_zero(self):
        """Places는 일요일이 0 — Python weekday()(월=0)를 그대로 쓰면 하루 밀린다"""
        assert hours_conflict([period(0, 9, 18)], SUNDAY, "오전") is None

    def test_overnight_period_covers_next_day_early(self):
        """월 22시~화 2시 영업은 화요일 야간(21~24시)과 겹치지 않지만, 화 22시~수 2시는 겹친다"""
        assert hours_conflict([period(2, 22, 2, close_day=3)], TUESDAY, "야간") is None

    def test_24_hours_never_conflicts(self):
        assert hours_conflict([{"open": {"day": 0, "hour": 0, "minute": 0}, "close": None}], TUESDAY, "야간") is None

    def test_unknown_hours_or_slot_is_not_judged(self):
        """모르는 건 경고하지 않는다 — 빈 periods·None·허용 밖 시간대"""
        assert hours_conflict([], TUESDAY, "점심") is None
        assert hours_conflict(None, TUESDAY, "점심") is None
        assert hours_conflict([period(2, 17, 22)], TUESDAY, "새벽") is None


def test_find_conflicts_skips_transit_hubs():
    """역은 인접 장소 시간대를 따라가는 앵커라 영업시간으로 판단하지 않는다"""
    station = SortedPlace(place=make_place("ChIJstation1", ["train_station"]), time_slot="야간")
    hours = {"ChIJstation1": [period(2, 5, 20)]}
    assert find_conflicts([station], TUESDAY, hours) == []


# ── 수선 ─────────────────────────────────────────────────────────────────────

A, B = "ChIJaaaaaaaaaa", "ChIJbbbbbbbbbb"
# A는 저녁에만 연다 — 첫 정렬이 A를 점심에 넣으면 위반
HOURS = {A: [period(2, 17, 22)], B: [period(2, 9, 22)]}
FIRST = {"places": [{"place_id": A, "time_slot": "점심"}, {"place_id": B, "time_slot": "오후"}]}
FIXED = {"places": [{"place_id": B, "time_slot": "점심"}, {"place_id": A, "time_slot": "저녁"}]}


async def _sort(repair_payload: object | Exception, hours: dict | None = None) -> tuple[list[SortedPlace], AsyncMock]:
    """첫 정렬은 FIRST, 수선 호출은 repair_payload를 돌려주는 상태로 정렬을 돌린다"""
    chain = type("Chain", (), {"ainvoke": AsyncMock(return_value=AIMessage(content=json.dumps(FIRST)))})()
    repair = AsyncMock(side_effect=repair_payload) if isinstance(repair_payload, Exception) \
        else AsyncMock(return_value=AIMessage(content=json.dumps(repair_payload, ensure_ascii=False)))
    fake_llm = type("LLM", (), {"ainvoke": repair})()
    req = SortRequest(places=[make_place(A), make_place(B)], date=TUESDAY)
    with patch.object(type(sort_service.sort_prompt), "__or__", return_value=chain), \
         patch.object(sort_service, "_llm", fake_llm), \
         patch.object(sort_service, "infer_transit_modes", AsyncMock(return_value={})), \
         patch.object(sort_service, "fetch_opening_hours", AsyncMock(return_value=HOURS if hours is None else hours)):
        result = await sort_service.sort_places(req)
    return result.places, repair


def _slots(places: list[SortedPlace]) -> dict[str, str]:
    return {sp.place.place_id: sp.time_slot for sp in places}


@pytest.mark.asyncio
async def test_repair_used_when_it_removes_conflicts():
    """위반이 있으면 사유를 주고 다시 정렬 — 위반이 줄었으면 수선 결과를 쓴다 (정상 경로)"""
    places, repair = await _sort(FIXED)
    assert repair.await_count == 1
    assert _slots(places) == {A: "저녁", B: "점심"}


@pytest.mark.asyncio
async def test_no_repair_call_without_conflicts():
    """위반이 없으면 추가 LLM 호출이 없다 — 비용은 위반이 있을 때만"""
    _, repair = await _sort(FIXED, hours={A: [period(2, 9, 22)], B: [period(2, 9, 22)]})
    assert repair.await_count == 0


@pytest.mark.asyncio
async def test_invalid_repair_keeps_original():
    """수선이 장소를 누락하면(가드레일 위반) 원본 유지 — 개선 시도가 요청을 실패시키면 안 된다"""
    places, _ = await _sort({"places": [{"place_id": A, "time_slot": "저녁"}]})
    assert _slots(places) == {A: "점심", B: "오후"}


@pytest.mark.asyncio
async def test_repair_call_failure_keeps_original():
    places, _ = await _sort(RuntimeError("timeout"))
    assert _slots(places) == {A: "점심", B: "오후"}


@pytest.mark.asyncio
async def test_repair_not_better_keeps_original():
    """수선해도 위반이 줄지 않으면 원본 유지"""
    places, _ = await _sort(FIRST)
    assert _slots(places) == {A: "점심", B: "오후"}


@pytest.mark.asyncio
async def test_hours_unavailable_skips_check():
    """영업시간을 못 받으면(Nest 실패 → 빈 dict) 검사를 건너뛴다"""
    places, repair = await _sort(FIXED, hours={})
    assert repair.await_count == 0
    assert _slots(places) == {A: "점심", B: "오후"}
