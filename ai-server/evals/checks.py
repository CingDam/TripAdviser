"""챗봇 회귀 평가 채점 — LLM 심판 없이 결정적으로 판정하는 순수 함수 모음.

답변 문장의 "좋고 나쁨"은 보지 않는다. 대신 사용자가 화면에서 겪는 결과만 본다:
어떤 버튼(action)이 떴는지, 필요한 tool을 불렀는지, 이미 담긴 장소를 또 권했는지, 답이 비었는지.
같은 입력·같은 녹화로 돌리면 같은 점수가 나와야 모델·프롬프트 비교가 숫자로 의미를 가진다.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any

ACTION_TYPES = ("add", "replace", "generate", "sort_day", "none")

# cases.json의 expect에 쓸 수 있는 키 — 오타 난 키가 조용히 무시돼 "항상 통과"가 되는 것을 막는다
EXPECT_KEYS = frozenset({
    "action_type",         # str 또는 str 목록(허용값 중 하나)
    "must_call_tools",     # 전부 호출해야 함
    "must_call_any_tools", # 하나 이상 호출해야 함
    "must_not_call_tools", # 하나도 호출하면 안 됨
    "must_not_mention",    # 답변·버튼 장소 어디에도 나오면 안 됨
    "must_not_propose",    # 버튼 장소에 같은 이름이 나오면 안 됨 — 정확 일치만 (답변에서 "이미 담긴 X는 뺐어요"는 허용)
    "must_mention_any",    # 답변에 하나 이상 나와야 함
    "must_remove",         # 교체 버튼의 remove_names에 전부 있어야 함
    "target_date",         # 버튼의 target_date가 이 날짜여야 함
    "generate_cities",     # 생성 버튼의 도시(city·day_cities)에 전부 나와야 함
    "regenerate_dates",    # 생성 버튼의 regenerate_dates에 전부 있어야 함
    "reply_min_chars",     # 답변 최소 글자 수
})
CASE_KEYS = frozenset({
    "id", "category", "note", "message", "city", "day_plans", "history",
    "nearby_places", "nearby_category", "center_lat", "center_lng", "travel_style", "expect",
})
_LIST_EXPECT_KEYS = EXPECT_KEYS - {"action_type", "target_date", "reply_min_chars"}

# 실행 흐름이 망가진 신호 — 문항 기대와 무관하게 실패로 본다
FATAL_FLAGS = frozenset({"max_steps"})

# 이름 비교용 정규화 — 공백·가운뎃점·하이픈 차이("오사카 성" vs "오사카성")를 같은 장소로 본다
_NAME_STRIP_RE = re.compile(r"[\s·\-_.,()\[\]'\"]+")
# 너무 짧은 이름(한 글자)은 부분 일치로 쓰면 아무 문장에나 걸린다
_MIN_PARTIAL_LEN = 2

# 녹화 키에서 뺄 인자 — 일정 원본은 문항마다 고정이고 크기만 키워 키 비교를 불안정하게 만든다
_KEY_IGNORED_ARGS = frozenset({"_day_plans"})


@dataclass
class TurnResult:
    """SSE 스트림 한 턴을 채점에 필요한 모양으로 모은 결과"""
    tools_called: list[str] = field(default_factory=list)
    reply: str = ""
    action: dict | None = None
    follow_ups: list[str] = field(default_factory=list)
    error: str | None = None
    done: bool = False
    flags: list[str] = field(default_factory=list)
    replay_misses: list[str] = field(default_factory=list)


def parse_sse(lines: list[str]) -> TurnResult:
    """agent_stream이 내보낸 `data: {...}` 줄들을 TurnResult로 모은다.

    tool 목록은 thinking 이벤트 순서 그대로 둔다(중복 포함) — 같은 tool 반복 호출도 궤적 정보다.
    """
    turn = TurnResult()
    for line in lines:
        text = line.strip()
        if not text.startswith("data:"):
            continue
        try:
            event = json.loads(text.removeprefix("data:").strip())
        except json.JSONDecodeError:
            continue
        kind = event.get("type")
        if kind == "thinking":
            turn.tools_called.append(str(event.get("tool", "")))
        elif kind == "done":
            turn.done = True
            turn.reply = str(event.get("reply") or "")
            turn.action = event.get("action")
            turn.follow_ups = list(event.get("follow_ups") or [])
        elif kind == "error":
            turn.error = str(event.get("message") or "error")
    return turn


def action_type(action: dict | None) -> str:
    """done.action → add/replace/generate/none. 판정 순서는 agent_reply._build_action과 같다"""
    if not action:
        return "none"
    # 화면 동작 제안은 동작 이름이 곧 종류다(sort_day …) — 새 동작은 ACTION_TYPES에도 더한다
    if action.get("app_action"):
        return str(action["app_action"].get("type") or "none")
    if action.get("generate"):
        return "generate"
    if action.get("remove_names"):
        return "replace"
    if action.get("places"):
        return "add"
    return "none"


def normalize_name(name: str) -> str:
    return _NAME_STRIP_RE.sub("", name).lower()


def names_match(a: str, b: str) -> bool:
    """장소명 같음 판정 — 정규화 후 같거나, 짧은 쪽이 2자 이상이면서 긴 쪽에 포함될 때.
    "이치란"과 "이치란 라멘 도톤보리점"을 같은 장소로 본다(지점명 붙은 재추천을 잡기 위해)."""
    na, nb = normalize_name(a), normalize_name(b)
    if not na or not nb:
        return False
    if na == nb:
        return True
    short, long_ = (na, nb) if len(na) <= len(nb) else (nb, na)
    return len(short) >= _MIN_PARTIAL_LEN and short in long_


def text_mentions(text: str, name: str) -> bool:
    n = normalize_name(name)
    return len(n) >= _MIN_PARTIAL_LEN and n in normalize_name(text)


def _action_place_names(action: dict | None) -> list[str]:
    if not action:
        return []
    return [str(p.get("name", "")) for p in action.get("places") or [] if isinstance(p, dict)]


def _generate_cities(action: dict | None) -> list[str]:
    gen = (action or {}).get("generate") or {}
    cities = [str(gen.get("city") or "")]
    cities += [str(v) for v in (gen.get("day_cities") or {}).values()]
    return [c for c in cities if c]


def validate_case(case: dict) -> list[str]:
    """문항 형식 오류 목록 — 비어 있으면 정상. 실행 전에 걸러 과금 없이 실패를 드러낸다"""
    errors: list[str] = []
    for key in ("id", "message", "city"):
        if not isinstance(case.get(key), str) or not case.get(key):
            errors.append(f"{key} 누락")
    unknown = set(case) - CASE_KEYS
    if unknown:
        errors.append(f"알 수 없는 문항 키: {sorted(unknown)}")
    expect = case.get("expect")
    if not isinstance(expect, dict) or not expect:
        errors.append("expect 누락")
        return errors
    unknown_expect = set(expect) - EXPECT_KEYS
    if unknown_expect:
        errors.append(f"알 수 없는 expect 키: {sorted(unknown_expect)}")
    at = expect.get("action_type")
    if at is not None:
        allowed = [at] if isinstance(at, str) else at
        if not isinstance(allowed, list) or any(a not in ACTION_TYPES for a in allowed):
            errors.append(f"action_type은 {ACTION_TYPES} 중 하나(또는 목록)여야 함: {at}")
    for key in _LIST_EXPECT_KEYS & set(expect):
        if not isinstance(expect[key], list) or not all(isinstance(v, str) for v in expect[key]):
            errors.append(f"{key}는 문자열 목록이어야 함")
    if "reply_min_chars" in expect and not isinstance(expect["reply_min_chars"], int):
        errors.append("reply_min_chars는 정수여야 함")
    return errors


def check_case(expect: dict, turn: TurnResult) -> list[str]:
    """실패 사유 목록 — 비어 있으면 통과. 사유는 사람이 결과 파일만 보고 원인을 짚을 수 있게 쓴다"""
    failures: list[str] = []

    # 흐름 자체가 깨진 경우 — 나머지 기대는 의미가 없으므로 여기서 끝낸다
    if turn.error:
        return [f"error 이벤트: {turn.error}"]
    if not turn.done:
        return ["done 이벤트 없음"]
    for miss in turn.replay_misses:
        failures.append(f"녹화 없음: {miss}")
    for flag in turn.flags:
        if flag in FATAL_FLAGS:
            failures.append(f"흐름 이상: {flag}")

    got_type = action_type(turn.action)
    want_type = expect.get("action_type")
    if want_type is not None:
        allowed = [want_type] if isinstance(want_type, str) else want_type
        if got_type not in allowed:
            failures.append(f"action_type {got_type} (기대 {'/'.join(allowed)})")

    called = set(turn.tools_called)
    for tool in expect.get("must_call_tools", []):
        if tool not in called:
            failures.append(f"tool 미호출: {tool}")
    any_tools = expect.get("must_call_any_tools", [])
    if any_tools and not called & set(any_tools):
        failures.append(f"tool 미호출(하나 이상): {'/'.join(any_tools)}")
    for tool in expect.get("must_not_call_tools", []):
        if tool in called:
            failures.append(f"불필요한 tool 호출: {tool}")

    proposed = _action_place_names(turn.action)
    for name in expect.get("must_not_mention", []):
        if text_mentions(turn.reply, name):
            failures.append(f"답변에 금지 장소 언급: {name}")
        elif any(names_match(name, p) for p in proposed):
            failures.append(f"버튼에 금지 장소: {name}")
    # 재추천은 정확히 같은 이름만 — 챗봇의 제안 검사(tools/proposal_check.split_existing)와 같은 기준.
    # 부분 일치로 보면 일정의 '오사카 성'이 '스타벅스 오사카성공원점'을, '도톤보리'가 '이치란 도톤보리점'을 재추천으로 잡는다
    for name in expect.get("must_not_propose", []):
        want = normalize_name(name)
        hit = next((p for p in proposed if want and normalize_name(p) == want), None)
        if hit:
            failures.append(f"이미 담긴 장소 재추천: {hit}")

    mention_any = expect.get("must_mention_any", [])
    if mention_any and not any(text_mentions(turn.reply, n) for n in mention_any):
        failures.append(f"답변에 필수 언급 없음: {'/'.join(mention_any)}")

    removes = [str(n) for n in (turn.action or {}).get("remove_names") or []]
    for name in expect.get("must_remove", []):
        if not any(names_match(name, r) for r in removes):
            failures.append(f"교체 대상 누락: {name} (remove_names={removes})")

    want_date = expect.get("target_date")
    if want_date is not None:
        act = turn.action or {}
        got_date = act.get("target_date") or (act.get("app_action") or {}).get("date")
        if got_date != want_date:
            failures.append(f"target_date {got_date} (기대 {want_date})")

    gen_cities = _generate_cities(turn.action)
    for city in expect.get("generate_cities", []):
        if not any(text_mentions(c, city) for c in gen_cities):
            failures.append(f"생성 도시 누락: {city} (got {gen_cities})")

    regen = ((turn.action or {}).get("generate") or {}).get("regenerate_dates") or []
    for d in expect.get("regenerate_dates", []):
        if d not in regen:
            failures.append(f"재생성 날짜 누락: {d} (got {regen})")

    min_chars = expect.get("reply_min_chars")
    if min_chars is not None and len(turn.reply.strip()) < min_chars:
        failures.append(f"답변 짧음: {len(turn.reply.strip())}자 (최소 {min_chars})")

    return failures


def call_key(tool: str, kwargs: dict[str, Any]) -> str:
    """녹화·재생 매칭 키 — tool 이름 + 인자(정렬된 JSON). 주입 컨텍스트(도시·좌표)도 포함한다:
    같은 검색어라도 대화 도시가 바뀌면 다른 결과여야 하기 때문이다."""
    args = {k: v for k, v in kwargs.items() if k not in _KEY_IGNORED_ARGS}
    return f"{tool} {json.dumps(args, sort_keys=True, ensure_ascii=False, default=str)}"


def nearest_recording(tool: str, kwargs: dict[str, Any], entries: list[dict]) -> dict | None:
    """정확히 같은 호출이 녹화에 없을 때 대신 쓸 녹화 — 같은 tool 중 인자가 가장 많이 겹치는 것.

    tool 판단 모델은 실행마다 검색어(keyword)·날짜를 조금씩 다르게 쓴다. 정확 일치만 받으면
    검색이 통째로 실패한 것으로 재생돼 문항 3분의 1이 모델 품질과 무관하게 떨어졌다(2026-12-07, 19/53).
    문항 하나의 녹화 안에서만 찾으므로 도시·좌표는 대개 같고, 겹치는 수가 같으면 먼저 녹화된 쪽을 쓴다.
    그 tool의 녹화가 하나도 없으면 None — 녹화 때 없던 조회를 새로 한 것이라 실패로 남긴다.
    """
    args = {k: v for k, v in kwargs.items() if k not in _KEY_IGNORED_ARGS}
    best: dict | None = None
    best_score = (-1, False)
    for entry in entries:
        if entry.get("tool") != tool:
            continue
        recorded = entry.get("args") or {}
        # 겹치는 수가 같으면 예외가 녹화된 호출보다 결과가 있는 호출을 쓴다 — 실패 녹화로 흐름이 끊기지 않게
        score = (sum(1 for k, v in args.items() if recorded.get(k) == v), "result" in entry)
        if score > best_score:
            best, best_score = entry, score
    return best


def _price_for(model: str, prices: dict[str, tuple[float, float]]) -> tuple[float, float] | None:
    # 응답 메타의 모델명은 "models/gemini-..."나 버전 접미사가 붙을 수 있어 접두 일치로 찾는다.
    # 긴 이름부터 비교해야 "gemini-2.5-flash"가 "gemini-2.5-flash-lite"를 가로채지 않는다
    name = model.removeprefix("models/")
    for key in sorted(prices, key=len, reverse=True):
        if name.startswith(key):
            return prices[key]
    return None


def estimate_cost(by_model: list[dict], prices: dict[str, tuple[float, float]]) -> tuple[float, list[str]]:
    """모델별 토큰 → 달러. prices는 {모델: (입력 $/1M, 출력 $/1M)}.
    캐시 적중 토큰도 정가로 계산한다(상한 추정). 단가를 모르는 모델은 이름만 돌려준다."""
    total = 0.0
    unknown: list[str] = []
    for row in by_model:
        price = _price_for(str(row.get("model", "")), prices)
        if price is None:
            unknown.append(str(row.get("model", "")))
            continue
        total += row.get("input", 0) / 1_000_000 * price[0] + row.get("output", 0) / 1_000_000 * price[1]
    return total, unknown


def summarize(rows: list[dict]) -> dict:
    """문항별 결과 → 전체·유형별 통과율, 토큰·지연·비용 합계와 평균.
    rows 항목: {category, passed, tokens:{input,output,cached}, latency_ms, cost_usd}"""
    n = len(rows)
    passed = sum(1 for r in rows if r.get("passed"))
    tokens = {k: sum(int((r.get("tokens") or {}).get(k, 0)) for r in rows) for k in ("input", "output", "cached")}
    latency = sum(int(r.get("latency_ms", 0)) for r in rows)
    cost = sum(float(r.get("cost_usd", 0.0)) for r in rows)

    by_category: dict[str, dict[str, int]] = {}
    for r in rows:
        bucket = by_category.setdefault(str(r.get("category") or "기타"), {"total": 0, "passed": 0})
        bucket["total"] += 1
        bucket["passed"] += 1 if r.get("passed") else 0

    return {
        "total": n,
        "passed": passed,
        "pass_rate": round(passed / n, 4) if n else 0.0,
        "tokens_sum": tokens,
        "tokens_avg": {k: round(v / n, 1) if n else 0.0 for k, v in tokens.items()},
        "latency_ms_sum": latency,
        "latency_ms_avg": round(latency / n, 1) if n else 0.0,
        "cost_usd_sum": round(cost, 4),
        "cost_usd_avg": round(cost / n, 5) if n else 0.0,
        "by_category": by_category,
    }


# 반복 실행 분류(EnvOpt식) — 같은 문항을 k번 돌린 결과를 셋으로 나눈다.
# 항상 실패: 프롬프트·코드 문제이거나 문항 자체가 깨졌다 → 원인부터 본다
# 항상 통과: 모델·프롬프트 비교에 정보가 없다
# 가끔 통과: 개선 여지가 있는 문항 — 비교할 때 이 묶음의 통과 횟수를 본다
VERDICT_LABELS = {"always_fail": "항상 실패", "flaky": "가끔 통과", "always_pass": "항상 통과"}


def classify_runs(passes: list[bool]) -> str:
    """한 문항의 반복 실행 통과 여부 → always_fail · flaky · always_pass"""
    if not passes or not any(passes):
        return "always_fail"
    return "always_pass" if all(passes) else "flaky"


def stability_report(rows: list[dict]) -> dict:
    """반복 실행 결과 행(같은 id가 여러 번) → 문항별 통과 횟수·분류와 분류별 문항 id.
    rows 항목: {id, category, passed, failures}. 문항 순서는 처음 나온 순서를 따른다"""
    grouped: dict[str, list[dict]] = {}
    for r in rows:
        grouped.setdefault(str(r["id"]), []).append(r)

    cases: list[dict] = []
    by_verdict: dict[str, list[str]] = {v: [] for v in VERDICT_LABELS}
    for cid, runs in grouped.items():
        passes = [bool(r.get("passed")) for r in runs]
        verdict = classify_runs(passes)
        by_verdict[verdict].append(cid)
        # 실패 사유별 횟수 — 매번 같은 이유인지, 실행마다 다른 이유인지 구분하려고 센다
        reasons: dict[str, int] = {}
        for r in runs:
            for reason in r.get("failures") or []:
                reasons[reason] = reasons.get(reason, 0) + 1
        cases.append({
            "id": cid,
            "category": runs[0].get("category", ""),
            "runs": len(runs),
            "passes": sum(passes),
            "verdict": verdict,
            "failure_counts": reasons,
        })
    return {"cases": cases, "by_verdict": by_verdict}
