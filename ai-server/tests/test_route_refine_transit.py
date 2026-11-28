"""시간대 내 순서 보정 + 데이터 기반 이동수단 판단. 외부 호출(Nest·Gemini)은 모킹한다."""
from unittest.mock import AsyncMock, patch

import pytest

from core.models import Location, Place, SortedPlace
from services import transit_service
from services.route_refine import refine_within_slots


def _id(pid: str) -> str:
    return pid.removeprefix("ChIJtestxx")


def _p(pid: str, lat: float, lng: float, types: list[str] | None = None) -> Place:
    # place_id 형식 검증(ChIJ...)을 통과하도록 접두사를 붙이고, 비교는 _id()로 되돌린다
    return Place(place_id=f"ChIJtestxx{pid}", name=pid, formatted_address="", location=Location(lat=lat, lng=lng), types=types or ["tourist_attraction"])


def _sp(pid, lat, lng, slot, types=None) -> SortedPlace:
    return SortedPlace(place=_p(pid, lat, lng, types), time_slot=slot)


class TestRefineWithinSlots:
    def test_zigzag_in_same_slot_is_straightened(self):
        # 오전 구간이 A(0) → C(0.04) → B(0.02)로 지그재그 — A → B → C가 더 짧다
        places = [_sp("A", 35.0, 139.0, "오전"), _sp("C", 35.04, 139.0, "오전"), _sp("B", 35.02, 139.0, "오전"),
                  _sp("L", 35.05, 139.0, "점심")]
        refined, saved = refine_within_slots(places)
        assert [_id(p.place.place_id) for p in refined] == ["A", "B", "C", "L"]
        assert saved > 0

    def test_slot_boundaries_never_cross(self):
        places = [_sp("A", 35.0, 139.0, "오전"), _sp("L", 35.0, 139.0, "점심"), _sp("B", 35.001, 139.0, "오전")]
        refined, _ = refine_within_slots(places)
        assert [_id(p.place.place_id) for p in refined] == ["A", "L", "B"]

    def test_run_with_hub_is_left_as_ai_ordered(self):
        places = [_sp("A", 35.0, 139.0, "오전"), _sp("S", 35.04, 139.0, "오전", ["train_station"]),
                  _sp("B", 35.02, 139.0, "오전")]
        refined, saved = refine_within_slots(places)
        assert [_id(p.place.place_id) for p in refined] == ["A", "S", "B"]
        assert saved == 0

    def test_tiny_gain_keeps_ai_order(self):
        # 수십 m 차이는 바꾸지 않는다
        places = [_sp("A", 35.0, 139.0, "오후"), _sp("C", 35.0003, 139.0, "오후"), _sp("B", 35.0002, 139.0, "오후")]
        refined, _ = refine_within_slots(places)
        assert [_id(p.place.place_id) for p in refined] == ["A", "C", "B"]


@pytest.mark.asyncio
class TestInferTransitModes:
    async def test_modes_from_distance_walk_time_and_nearby_stops(self):
        a = _p("a", 35.0000, 139.0)
        b = _p("b", 35.0050, 139.0)    # 0.56km → 도보 (조회 없음)
        c = _p("c", 35.0200, 139.0)    # 1.67km 회색지대 → 도보 12분 → 도보
        d = _p("d", 35.0700, 139.0)    # 5.6km → 근처 지하철역 → 전철
        e = _p("e", 35.1200, 139.0)    # 5.6km → 근처 버스 정류장만 → 버스

        async def fake_post(path, payload):
            if path == "walk-distance":
                return {"minutes": 12}
            lat = payload["lat"]
            if abs(lat - 35.07) < 1e-6:
                return [{"types": ["subway_station", "transit_station"]}]
            return [{"types": ["bus_station"]}]

        with patch.object(transit_service, "_nest_post", side_effect=fake_post) as post, \
             patch.object(transit_service, "estimate_transit_modes", new=AsyncMock()) as llm:
            modes = await transit_service.infer_transit_modes([a, b, c, d, e])

        modes = {_id(k): v for k, v in modes.items()}
        assert modes == {"a": None, "b": "도보", "c": "도보", "d": "전철", "e": "버스"}
        llm.assert_not_called()  # 데이터로 다 정해지면 AI를 부르지 않는다
        assert sum(1 for call in post.call_args_list if call.args[0] == "walk-distance") == 1

    async def test_only_unresolved_segments_fall_back_to_ai(self):
        a = _p("a", 35.0, 139.0)
        b = _p("b", 35.1, 139.0)  # 11km, 근처 역 없음 → AI 폴백
        c = _p("c", 35.2, 139.0)  # 11km, 기차역 → 전철 (30km 이하)

        async def fake_post(path, payload):
            return [] if abs(payload["lat"] - 35.1) < 1e-6 else [{"types": ["train_station"]}]

        with patch.object(transit_service, "_nest_post", side_effect=fake_post), \
             patch.object(transit_service, "estimate_transit_modes",
                          new=AsyncMock(return_value={"ChIJtestxxa": None, "ChIJtestxxb": "차량", "ChIJtestxxc": "버스"})) as llm:
            modes = await transit_service.infer_transit_modes([a, b, c])

        modes = {_id(k): v for k, v in modes.items()}
        assert modes == {"a": None, "b": "차량", "c": "전철"}  # c는 데이터 값을 유지
        llm.assert_awaited_once()

    async def test_lookup_failure_never_breaks(self):
        a, b = _p("a", 35.0, 139.0), _p("b", 35.1, 139.0)
        with patch.object(transit_service, "_nest_post", side_effect=RuntimeError("down")), \
             patch.object(transit_service, "estimate_transit_modes", new=AsyncMock(return_value={})):
            modes = await transit_service.infer_transit_modes([a, b])
        modes = {_id(k): v for k, v in modes.items()}
        assert modes == {"a": None, "b": None}
