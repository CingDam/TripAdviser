"""챗봇 회귀 평가 채점(evals/checks.py) — LLM 없이 결정적으로 판정하는지 고정한다.

채점이 틀리면 모델 비교 숫자 전체가 거짓말이 된다. 특히 "항상 통과"로 새는 경우
(오타 난 expect 키, 지점명 붙은 재추천, error 이벤트)를 막는다.
"""
import json
from pathlib import Path

import pytest

from evals.checks import (
    TurnResult,
    action_type,
    call_key,
    check_case,
    classify_runs,
    estimate_cost,
    names_match,
    nearest_recording,
    parse_sse,
    stability_report,
    summarize,
    validate_case,
)

CASES_PATH = Path(__file__).resolve().parent.parent / "evals" / "cases.json"
ADD_ACTION = {"places": [{"name": "멘야 무사시", "category": "식당"}], "target_date": "2027-01-15", "remove_names": []}


def _sse(**payload: object) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _turn(**kwargs: object) -> TurnResult:
    base = {"done": True, "reply": "근처 라멘집으로 멘야 무사시를 추천해요. 줄이 길 수 있어요."}
    return TurnResult(**{**base, **kwargs})


# ── SSE 파싱 ─────────────────────────────────────────────────────────────────

def test_parse_sse_collects_tools_reply_and_action():
    """정상 턴 — thinking 순서대로 tool, done의 답변·버튼·후속 질문을 모은다"""
    lines = [
        _sse(type="thinking", step=1, tool="search_places", label="장소 검색 중"),
        _sse(type="thinking_result", step=1, summary="3곳 발견", ok=True),
        _sse(type="thinking", step=2, tool="propose_add_places", label=""),
        _sse(type="token", text="추천"),
        _sse(type="done", reply="추천해요", action=ADD_ACTION, follow_ups=["카페는?"]),
    ]
    turn = parse_sse(lines)
    assert turn.tools_called == ["search_places", "propose_add_places"]
    assert (turn.done, turn.reply, turn.action, turn.follow_ups) == (True, "추천해요", ADD_ACTION, ["카페는?"])


def test_parse_sse_records_error_event():
    turn = parse_sse([_sse(type="error", message="잠시 후 다시 시도해 주세요")])
    assert turn.error == "잠시 후 다시 시도해 주세요"
    assert turn.done is False


# ── action 종류 ──────────────────────────────────────────────────────────────

@pytest.mark.parametrize(("action", "expected"), [
    (None, "none"),
    (ADD_ACTION, "add"),
    ({"places": [], "remove_names": ["우메다 공중정원"]}, "replace"),        # 삭제 전용 교체
    ({"places": [{"name": "A"}], "remove_names": ["B"]}, "replace"),
    ({"places": [], "generate": {"city": "오사카", "day_cities": {}}}, "generate"),
    ({"places": [], "remove_names": []}, "none"),
    ({"places": [], "app_action": {"type": "sort_day", "date": "2027-01-15"}}, "sort_day"),
])
def test_action_type(action: dict | None, expected: str):
    assert action_type(action) == expected


# ── 장소명 비교 ──────────────────────────────────────────────────────────────

@pytest.mark.parametrize(("a", "b", "expected"), [
    ("오사카 성", "오사카성", True),               # 띄어쓰기 차이
    ("이치란", "이치란 라멘 도톤보리점", True),       # 지점명 붙은 재추천
    ("Blue Bottle", "blue bottle kyoto", True),
    ("기온", "기온 코너", True),
    ("성", "오사카 성", False),                    # 한 글자는 부분 일치로 쓰지 않는다
    ("금각사", "은각사", False),
    ("", "금각사", False),
])
def test_names_match(a: str, b: str, expected: bool):
    assert names_match(a, b) is expected


# ── 채점 ─────────────────────────────────────────────────────────────────────

def test_check_passes_when_all_expectations_met():
    """정상 경로 — 기대를 모두 만족하면 실패 사유가 없다"""
    expect = {
        "action_type": "add", "must_call_tools": ["search_places"], "must_not_call_tools": ["generate_full_itinerary"],
        "must_not_propose": ["오사카 성"], "target_date": "2027-01-15", "reply_min_chars": 10,
    }
    turn = _turn(tools_called=["search_places", "propose_add_places"], action=ADD_ACTION)
    assert check_case(expect, turn) == []


def test_check_action_type_mismatch():
    failures = check_case({"action_type": "add"}, _turn(action=None))
    assert failures == ["action_type none (기대 add)"]


def test_check_action_type_accepts_any_of_list():
    assert check_case({"action_type": ["add", "none"]}, _turn(action=None)) == []


def test_check_error_event_fails_regardless_of_expect():
    """error 이벤트는 기대가 느슨해도 실패 — 빈 기대로 "항상 통과"가 되지 않게"""
    failures = check_case({"action_type": ["add", "none"]}, TurnResult(error="LLM 타임아웃"))
    assert failures == ["error 이벤트: LLM 타임아웃"]


def test_check_missing_done_fails():
    assert check_case({"reply_min_chars": 1}, TurnResult()) == ["done 이벤트 없음"]


def test_check_replay_miss_and_max_steps_fail():
    turn = _turn(replay_misses=['search_places {"category": "식당"}'], flags=["max_steps", "force_propose"])
    failures = check_case({"reply_min_chars": 1}, turn)
    assert failures == ['녹화 없음: search_places {"category": "식당"}', "흐름 이상: max_steps"]


def test_check_tool_expectations():
    expect = {
        "must_call_tools": ["get_weather"],
        "must_call_any_tools": ["search_places", "compare_places"],
        "must_not_call_tools": ["generate_full_itinerary"],
    }
    failures = check_case(expect, _turn(tools_called=["generate_full_itinerary"]))
    assert failures == [
        "tool 미호출: get_weather",
        "tool 미호출(하나 이상): search_places/compare_places",
        "불필요한 tool 호출: generate_full_itinerary",
    ]


def test_check_must_not_propose_catches_same_place_despite_spacing():
    """이미 담긴 장소를 띄어쓰기만 바꿔 다시 권하면 잡는다"""
    action = {"places": [{"name": "오사카성"}], "remove_names": []}
    failures = check_case({"must_not_propose": ["오사카 성"]}, _turn(action=action))
    assert failures == ["이미 담긴 장소 재추천: 오사카성"]


def test_check_must_not_propose_allows_other_place_sharing_the_name():
    """이름 일부만 겹치는 다른 장소(성 근처 카페·거리 안 식당)는 재추천이 아니다 — 제안 검사와 같은 기준"""
    action = {"places": [{"name": "스타벅스 오사카성공원 모리노미야점"}, {"name": "이치란 도톤보리점 별관"}], "remove_names": []}
    assert check_case({"must_not_propose": ["오사카 성", "도톤보리"]}, _turn(action=action)) == []


def test_check_must_not_propose_allows_reply_mention():
    """답변에서 "이미 담긴 X는 뺐어요"라고 말하는 건 허용 — 버튼 장소만 본다"""
    turn = _turn(reply="이미 담긴 이치란은 빼고 골랐어요.", action=ADD_ACTION)
    assert check_case({"must_not_propose": ["이치란"]}, turn) == []


def test_check_must_not_mention_checks_reply_and_button():
    assert check_case({"must_not_mention": ["멘야 무사시"]}, _turn()) == ["답변에 금지 장소 언급: 멘야 무사시"]
    turn = _turn(reply="라멘집을 골랐어요.", action=ADD_ACTION)
    assert check_case({"must_not_mention": ["멘야무사시"]}, turn) == ["버튼에 금지 장소: 멘야무사시"]


def test_check_must_mention_any():
    expect = {"must_mention_any": ["효탄스시", "우오덴"]}
    assert check_case(expect, _turn(reply="효탄 스시 본점이 가장 평점이 높아요.")) == []
    assert check_case(expect, _turn(reply="모두 좋아요.")) == ["답변에 필수 언급 없음: 효탄스시/우오덴"]


def test_check_must_remove():
    action = {"places": [{"name": "아베노 하루카스"}], "remove_names": ["햅파이브"]}
    failures = check_case({"must_remove": ["우메다 공중정원"]}, _turn(action=action))
    assert failures == ["교체 대상 누락: 우메다 공중정원 (remove_names=['햅파이브'])"]


def test_check_target_date_mismatch():
    action = {**ADD_ACTION, "target_date": None}
    assert check_case({"target_date": "2027-01-15"}, _turn(action=action)) == ["target_date None (기대 2027-01-15)"]


def test_check_generate_cities_reads_day_cities_with_arrows():
    """화살표·괄호가 붙은 day_cities 값("교토→오사카 (도톤보리)")에서도 도시를 찾는다"""
    action = {"places": [], "generate": {
        "city": "오사카", "day_cities": {"2027-01-16": "교토→오사카 (도톤보리)"}, "regenerate_dates": [],
    }}
    assert check_case({"generate_cities": ["오사카", "교토"]}, _turn(action=action)) == []
    assert check_case({"generate_cities": ["나라"]}, _turn(action=action)) == [
        "생성 도시 누락: 나라 (got ['오사카', '교토→오사카 (도톤보리)'])",
    ]


def test_check_regenerate_dates():
    action = {"places": [], "generate": {"city": "제주", "day_cities": {}, "regenerate_dates": []}}
    assert check_case({"regenerate_dates": ["2027-01-14"]}, _turn(action=action)) == [
        "재생성 날짜 누락: 2027-01-14 (got [])",
    ]


def test_check_reply_min_chars_ignores_whitespace():
    assert check_case({"reply_min_chars": 5}, _turn(reply="  네  \n")) == ["답변 짧음: 1자 (최소 5)"]


# ── 문항 형식 ────────────────────────────────────────────────────────────────

def test_validate_case_rejects_typo_expect_key():
    """오타 키(must_call_tool)가 조용히 무시돼 항상 통과하는 것을 막는다"""
    case = {"id": "x", "message": "m", "city": "c", "expect": {"must_call_tool": ["search_places"]}}
    assert validate_case(case) == ["알 수 없는 expect 키: ['must_call_tool']"]


def test_validate_case_rejects_bad_action_type_and_missing_fields():
    errors = validate_case({"id": "x", "expect": {"action_type": "delete"}})
    assert "message 누락" in errors
    assert "city 누락" in errors
    assert any(e.startswith("action_type은") for e in errors)


def test_bundled_cases_are_valid():
    """평가 문항 파일 자체가 형식에 맞고 id가 겹치지 않는다 — 실행(과금) 전에 깨진 문항을 잡는다"""
    cases = json.loads(CASES_PATH.read_text(encoding="utf-8"))["cases"]
    ids = [c["id"] for c in cases]
    assert len(ids) == len(set(ids))
    assert {c["id"]: validate_case(c) for c in cases if validate_case(c)} == {}


# ── 녹화 키·비용·요약 ────────────────────────────────────────────────────────

def test_call_key_ignores_arg_order_and_day_plans():
    a = call_key("search_places", {"category": "식당", "city": "오사카", "_day_plans": [1, 2]})
    b = call_key("search_places", {"city": "오사카", "category": "식당"})
    assert a == b
    assert a != call_key("search_places", {"city": "교토", "category": "식당"})


_TAPE = [
    {"tool": "search_places", "args": {"category": "카페", "city": "오사카", "keyword": "난바"}, "result": {"n": 1}},
    {"tool": "search_places", "args": {"category": "식당", "city": "오사카", "keyword": "도톤보리 맛집"}, "result": {"n": 2}},
    {"tool": "get_weather", "args": {"city": "오사카", "date": "2027-01-14"}, "result": {"n": 3}},
]


def test_nearest_recording_picks_same_tool_with_most_matching_args():
    # 검색어만 다른 호출 — 종류(식당)가 같은 녹화를 쓴다. 먼저 녹화된 카페 검색이 아니다
    hit = nearest_recording("search_places", {"category": "식당", "city": "오사카", "keyword": "도톤보리"}, _TAPE)
    assert hit is not None and hit["result"] == {"n": 2}


def test_nearest_recording_ignores_other_tools_even_if_args_match():
    hit = nearest_recording("get_weather", {"city": "오사카", "date": "2027-01-15", "_day_plans": [1]}, _TAPE)
    assert hit is not None and hit["result"] == {"n": 3}


def test_nearest_recording_prefers_result_over_recorded_exception_on_tie():
    tape = [
        {"tool": "search_places", "args": {"city": "오사카", "keyword": "a"}, "exception": "TimeoutError"},
        {"tool": "search_places", "args": {"city": "오사카", "keyword": "b"}, "result": {"n": 9}},
    ]
    hit = nearest_recording("search_places", {"city": "오사카", "keyword": "c"}, tape)
    assert hit is not None and hit.get("result") == {"n": 9}


def test_nearest_recording_returns_none_when_tool_was_never_recorded():
    # 녹화 때 없던 조회를 새로 한 것 — 가까운 녹화로 덮지 않고 실패로 남겨야 한다
    assert nearest_recording("estimate_budget", {"city": "오사카"}, _TAPE) is None


def test_estimate_cost_prefers_longest_prefix_and_reports_unknown():
    prices = {"gemini-2.5-flash": (0.30, 2.50), "gemini-2.5-flash-lite": (0.10, 0.40)}
    rows = [
        {"model": "models/gemini-2.5-flash-lite", "input": 1_000_000, "output": 1_000_000},
        {"model": "gemini-9-ultra", "input": 10, "output": 10},
    ]
    cost, unknown = estimate_cost(rows, prices)
    assert cost == pytest.approx(0.50)
    assert unknown == ["gemini-9-ultra"]


def test_summarize_totals_and_categories():
    rows = [
        {"category": "a", "passed": True, "tokens": {"input": 100, "output": 10, "cached": 0}, "latency_ms": 1000, "cost_usd": 0.01},
        {"category": "a", "passed": False, "tokens": {"input": 300, "output": 30, "cached": 50}, "latency_ms": 3000, "cost_usd": 0.03},
        {"category": "b", "passed": True, "tokens": {"input": 200, "output": 20, "cached": 0}, "latency_ms": 2000, "cost_usd": 0.02},
    ]
    s = summarize(rows)
    assert (s["total"], s["passed"], s["pass_rate"]) == (3, 2, 0.6667)
    assert s["tokens_sum"] == {"input": 600, "output": 60, "cached": 50}
    assert s["latency_ms_avg"] == 2000.0
    assert s["cost_usd_sum"] == pytest.approx(0.06)
    assert s["by_category"] == {"a": {"total": 2, "passed": 1}, "b": {"total": 1, "passed": 1}}


def test_summarize_empty():
    assert summarize([])["pass_rate"] == 0.0


def test_stability_report_groups_repeated_runs():
    rows = [
        {"id": "a", "category": "x", "passed": True, "failures": []},
        {"id": "a", "category": "x", "passed": False, "failures": ["tool 누락"]},
        {"id": "b", "category": "y", "passed": True, "failures": []},
        {"id": "b", "category": "y", "passed": True, "failures": []},
        {"id": "c", "category": "y", "passed": False, "failures": ["버튼 없음"]},
        {"id": "c", "category": "y", "passed": False, "failures": ["버튼 없음"]},
    ]
    report = stability_report(rows)
    assert report["by_verdict"] == {"always_fail": ["c"], "flaky": ["a"], "always_pass": ["b"]}
    a = report["cases"][0]
    assert (a["id"], a["runs"], a["passes"]) == ("a", 2, 1)
    assert report["cases"][2]["failure_counts"] == {"버튼 없음": 2}


@pytest.mark.parametrize("passes", [[], [False, False, False]])
def test_classify_runs_no_pass_is_always_fail(passes):
    # 빈 실행을 "항상 통과"로 세면 깨진 문항이 비교에서 조용히 사라진다
    assert classify_runs(passes) == "always_fail"
