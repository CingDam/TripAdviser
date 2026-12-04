"""ai-server 단위 테스트 — _extract_json, generate 검증, chat action normalize"""
import json
import pytest
from services.chat_service import (
    _extract_json,
    _normalize_action_places,
    _validate_and_fix_day_plan,
    ALLOWED_CATEGORIES,
)


# ── _extract_json ────────────────────────────────────────────────────────────

class TestExtractJson:
    def test_pure_json(self):
        raw = '{"key": "value"}'
        assert _extract_json(raw) == {"key": "value"}

    def test_code_fence_json(self):
        raw = '```json\n{"key": "value"}\n```'
        assert _extract_json(raw) == {"key": "value"}

    def test_code_fence_no_lang(self):
        raw = '```\n{"key": "value"}\n```'
        assert _extract_json(raw) == {"key": "value"}

    def test_mixed_text_before_after(self):
        raw = '이 장소들을 추천합니다.\n{"reply": "안녕", "action": null}\n참고하세요.'
        assert _extract_json(raw) == {"reply": "안녕", "action": None}

    def test_raises_on_no_json(self):
        with pytest.raises(json.JSONDecodeError):
            _extract_json("JSON이 전혀 없는 텍스트")

    def test_nested_json(self):
        raw = '{"day_plans": [{"date": "2025-06-01", "places": []}]}'
        result = _extract_json(raw)
        assert result["day_plans"][0]["date"] == "2025-06-01"


# ── _normalize_action_places ─────────────────────────────────────────────────

class TestNormalizeActionPlaces:
    def test_string_places(self):
        result = _normalize_action_places(["도쿄타워", "아사쿠사"])
        assert result == [
            {"name": "도쿄타워", "category": None},
            {"name": "아사쿠사", "category": None},
        ]

    def test_dict_places(self):
        result = _normalize_action_places([{"name": "스카이트리", "category": "관광지"}])
        assert result[0]["name"] == "스카이트리"
        assert result[0]["category"] == "관광지"

    def test_empty_name_filtered(self):
        result = _normalize_action_places(["", "  ", "유효한장소"])
        assert len(result) == 1
        assert result[0]["name"] == "유효한장소"

    def test_mixed_types(self):
        result = _normalize_action_places(["스시로", {"name": "일란", "category": "식당"}])
        assert len(result) == 2


# ── _validate_and_fix_day_plan ───────────────────────────────────────────────

class TestValidateAndFixDayPlan:
    def test_valid_categories_pass(self):
        dp = {"date": "2025-06-01", "places": [
            {"name": "도쿄타워", "category": "관광지"},
            {"name": "스시로", "category": "식당"},
            {"name": "스시로2", "category": "식당"},
            {"name": "스타벅스", "category": "카페"},
        ]}
        result = _validate_and_fix_day_plan(dp, "2025-06-01")
        assert len(result["places"]) == 4

    def test_invalid_category_corrected(self):
        dp = {"date": "2025-06-01", "places": [
            {"name": "이상한장소", "category": "unknown_type"},
        ]}
        result = _validate_and_fix_day_plan(dp, "2025-06-01")
        assert result["places"][0]["category"] == "관광지"

    def test_all_allowed_categories_accepted(self):
        for cat in ALLOWED_CATEGORIES:
            dp = {"date": "2025-06-01", "places": [{"name": "테스트", "category": cat}]}
            result = _validate_and_fix_day_plan(dp, "2025-06-01")
            assert result["places"][0]["category"] == cat


# ── generate 응답 검증 (통합 없이 로직만) ────────────────────────────────────

class TestGenerateValidation:
    def test_extra_date_not_in_request(self):
        """요청 날짜 외 날짜는 필터링돼야 한다."""
        req_dates = {"2025-06-01", "2025-06-02"}
        raw_day_plans = [
            {"date": "2025-06-01", "places": [{"name": "A", "category": "관광지"}]},
            {"date": "2025-06-02", "places": [{"name": "B", "category": "식당"}]},
            {"date": "2025-06-03", "places": [{"name": "C", "category": "카페"}]},  # extra
        ]
        filtered = [dp for dp in raw_day_plans if dp.get("date") in req_dates]
        assert len(filtered) == 2
        assert all(dp["date"] in req_dates for dp in filtered)

    def test_duplicate_place_names_removed(self):
        places = [
            {"name": "도쿄타워", "category": "관광지"},
            {"name": "도쿄타워", "category": "관광지"},  # 중복
            {"name": "스카이트리", "category": "관광지"},
        ]
        seen: set[str] = set()
        deduped = []
        for p in places:
            key = p["name"].strip().lower()
            if key not in seen:
                seen.add(key)
                deduped.append(p)
        assert len(deduped) == 2


# ── 생성 — 하루 장소 선택에 넘기는 값 ──────────────────────────────────────

class TestGenerateSelectionInputs:
    def _req(self, **kw):
        from core.models import GenerateRequest
        base = {"city": "오사카", "dates": ["2026-01-01", "2026-01-02", "2026-01-03"]}
        return GenerateRequest(**{**base, **kw})

    def test_날짜_지정_장소는_그_날의_필수_목록에만_들어간다(self):
        from services.chat_service import _must_by_date
        req = self._req(must_visit=["USJ"], day_cities={"2026-01-02": "오사카 (오사카 성, 우메다)"})
        got = _must_by_date(req)
        assert got["2026-01-02"] == ["USJ", "오사카 성", "우메다"]
        assert got["2026-01-01"] == ["USJ"]

    def test_도착일·출국일·이동일은_고르지_않는_날이다(self):
        from services.chat_service import _fixed_dates
        req = self._req(arrival_time="14:00", departure_time="18:00")
        assert _fixed_dates(req, {"2026-01-02"}) == {"2026-01-01", "2026-01-02", "2026-01-03"}

    def test_시각이_없으면_모든_날을_고른다(self):
        from services.chat_service import _fixed_dates
        assert _fixed_dates(self._req(), set()) == set()

    def test_속도를_안_보내면_보통이다(self):
        assert self._req().pace == "normal"

    def test_한_도시_여행은_도시를_옮기는_날이_없다(self):
        from services.chat_service import _move_dates
        assert _move_dates(self._req()) == set()

    def test_전날과_도시가_다르거나_하루_안에서_바뀌는_날이_이동일이다(self):
        from services.chat_service import _move_dates
        req = self._req(day_cities={"2026-01-01": "오사카 (오사카 성)", "2026-01-02": "교토→오사카", "2026-01-03": "오사카"})
        assert _move_dates(req) == {"2026-01-02"}  # 3일차는 전날 마지막 도시(오사카)와 같다

    def test_괄호_뒤에_화살표가_와도_이동일이다(self):
        from services.chat_service import _move_dates
        req = self._req(day_cities={"2026-01-01": "교토", "2026-01-02": "교토 (후시미 이나리) → 오사카 (도톤보리)"})
        assert _move_dates(req) == {"2026-01-02"}

    def test_skip_날은_이동일_판단에서_뺀다(self):
        from services.chat_service import _move_dates
        req = self._req(day_cities={"2026-01-01": "오사카", "2026-01-02": "_skip", "2026-01-03": "교토"})
        assert _move_dates(req) == {"2026-01-03"}


class TestGenerateEndToEnd:
    """LLM 응답을 고정하고 generate가 후보를 골라 예비와 함께 돌려주는지 본다."""

    @pytest.mark.asyncio
    async def test_후보를_골라_장소와_예비로_돌려준다(self):
        import json
        from unittest.mock import AsyncMock, MagicMock, patch
        from core.models import GenerateRequest
        from core.prompts import generate_prompt
        from services import chat_service

        cats = ["식당", "식당", "식당", "카페", "카페"] + ["관광지"] * 9
        places = [{"name": f"곳{i}", "category": c, "reason": "-", "score": 3, "stay_min": 90,
                   "lat": 34.69 + i * 0.005, "lng": 135.50} for i, c in enumerate(cats)]
        body = {"city": "오사카", "day_plans": [{"date": "2026-01-01", "city": "오사카", "places": places}]}
        chain = MagicMock()
        chain.ainvoke = AsyncMock(return_value=MagicMock(text=json.dumps(body, ensure_ascii=False)))

        with patch.object(type(generate_prompt), "__or__", return_value=chain):
            res = await chat_service.generate(GenerateRequest(city="오사카", dates=["2026-01-01"], pace="normal"))

        day = res.day_plans[0]
        assert 7 <= len(day.places) <= 9
        assert len(day.places) + len(day.reserves) == len(places)
        assert sum(p.category == "식당" for p in day.places) >= 2


def test_괄호가_여럿이면_괄호마다_장소를_읽는다():
    from core.models import GenerateRequest
    from services.chat_service import _must_by_date
    req = GenerateRequest(city="오사카", dates=["2026-01-01"], day_cities={"2026-01-01": "오사카 (A, B) → 교토 (C)"})
    assert _must_by_date(req)["2026-01-01"] == ["A", "B", "C"]


@pytest.mark.asyncio
async def test_한_도시_여행에_역이_끼고_이유가_빠져도_일정을_만든다():
    """2026-12-04 운영 502 재현 — 역 때문에 고르기를 건너뛰고(14곳), 빈 부가 값 하나로 응답 검증이 실패했다."""
    import json
    from unittest.mock import AsyncMock, MagicMock, patch
    from core.models import GenerateRequest
    from core.prompts import generate_prompt
    from services import chat_service

    cats = ["식당", "식당", "식당", "카페", "카페"] + ["관광지"] * 9
    places = [{"name": f"곳{i}", "category": c, "reason": "-", "score": 3, "stay_min": 90,
               "lat": 34.69 + i * 0.005, "lng": 135.50} for i, c in enumerate(cats)]
    places[1]["reason"] = None          # 이유 null
    places[2].pop("reason")             # 이유 빠짐
    places[3]["city"] = None            # 도시 null
    places.insert(0, {"name": "시즈오카역", "category": "교통", "reason": "-"})
    places.append({"name": "", "category": "관광지", "reason": "-"})  # 이름 없음
    body = {"city": "시즈오카", "day_plans": [{"date": "2026-01-01", "city": "시즈오카", "places": places}]}
    chain = MagicMock()
    chain.ainvoke = AsyncMock(return_value=MagicMock(text=json.dumps(body, ensure_ascii=False)))

    with patch.object(type(generate_prompt), "__or__", return_value=chain):
        res = await chat_service.generate(GenerateRequest(city="시즈오카", dates=["2026-01-01"], pace="packed"))

    day = res.day_plans[0]
    assert len(day.places) <= 9
    assert all(p.category != "교통" for p in day.places + day.reserves)
    assert all(p.name for p in day.places + day.reserves)
