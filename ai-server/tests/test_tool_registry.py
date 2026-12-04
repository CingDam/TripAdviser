"""tool 레지스트리 계약 + 결과 요약 회귀 — 요약을 각 tool 모듈로 옮긴 뒤에도 문구가 같아야 한다."""
import pytest

from services.tools import TOOL_EXECUTORS, TOOL_LABELS, TOOL_SCHEMAS, TOOLS, TOOLS_BY_NAME


def test_every_tool_follows_contract():
    assert len(TOOLS) == 11
    for t in TOOLS:
        assert t.name == t.schema["name"]
        assert t.label
        assert callable(t.execute) and callable(t.summarize)
    # 파생 뷰가 레지스트리와 일치
    assert [s["name"] for s in TOOL_SCHEMAS] == [t.name for t in TOOLS]
    assert set(TOOL_EXECUTORS) == set(TOOL_LABELS) == set(TOOLS_BY_NAME)


@pytest.mark.parametrize("name, result, expected", [
    ("search_places", {"places": [{}, {}]}, ("2곳 발견", True)),
    ("search_places", {"places": []}, ("0곳 발견", False)),
    ("get_weather", {"condition": "맑음", "max_temp_c": 12, "precipitation_probability": 30},
     ("맑음, 최고 12°C, 강수확률 30%", True)),
    ("compare_places", {"winner_by_popularity": "A"}, ("인기도 우위: A", True)),
    ("get_directions", {"distance_km": 1.2, "estimated_minutes": 15, "suggested_mode": "도보"},
     ("1.2km · 약 15분 (도보)", True)),
    ("get_directions", {"estimate": "추정 불가"}, ("추정 불가", True)),
    ("get_trip_context", {"total_days": 3, "empty_dates": ["a"]}, ("3일 일정, 빈 날짜 1곳", True)),
    ("evaluate_day_balance", {"verdict": "적당", "total": 4}, ("적당 (4곳)", True)),
    ("estimate_budget", {"per_person_total_krw": 120000}, ("1인 약 120,000원", True)),
    ("estimate_budget", {"advice": "날짜가 필요해요"}, ("날짜가 필요해요", False)),
    ("propose_add_places", {"count": 2}, ("2곳 추가 제안", True)),
    ("propose_replace_places", {"remove_count": 1, "add_count": 2}, ("1곳 → 2곳 교체 제안", True)),
    ("generate_full_itinerary", {"day_cities": {"d1": "오사카"}, "must_visit": ["USJ"]},
     ("1개 날짜 도시 매핑 + 전체 일정 제안 (필수 1곳)", True)),
    ("generate_full_itinerary", {"regenerate_dates": ["d1", "d2"]}, ("2개 날짜 재생성 제안", True)),
    ("propose_app_action", {"action": "sort_day", "date": "2027-01-15"}, ("2027-01-15 동선 정렬 제안", True)),
])
def test_summaries_unchanged(name, result, expected):
    assert TOOLS_BY_NAME[name].summarize(result) == expected
