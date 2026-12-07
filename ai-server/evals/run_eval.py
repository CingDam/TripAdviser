"""챗봇 회귀 평가 실행기 — agent_stream을 문항마다 직접 돌려 결정적으로 채점한다.

실제 Gemini를 부르므로 과금된다. CI(pytest)에서는 돌리지 않는다 — 채점 로직만 tests/test_eval_checks.py가 본다.

모드
- 기본(live): tool도 실제로 실행한다 (Nest·날씨 API 필요). 아무것도 저장하지 않는다
- --record : live와 같되 외부 조회 tool 결과를 evals/recordings/{case_id}.json에 저장한다
- --replay : 외부 조회 tool을 녹화로 바꿔 끼운다. 인자가 조금 다르면 같은 tool의 가장 가까운 녹화를 쓰고(결과의 loose_replays),
  그 tool의 녹화가 아예 없을 때만 "녹화 없음"으로 실패 처리

사용 예 (ai-server/에서)
  python evals/run_eval.py --record                 # 첫 실행 — 녹화
  python evals/run_eval.py --replay --out results.json
  python evals/run_eval.py --replay --reply-model gemini-3.5-flash-lite --out results-lite.json
  python evals/run_eval.py --replay --repeat 3        # 문항마다 3번 — 항상 실패·가끔 통과·항상 통과로 나눈다
"""
from __future__ import annotations

import argparse
import asyncio
import json
import logging
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Awaitable, Callable
from unittest.mock import patch

EVAL_DIR = Path(__file__).resolve().parent
# `python evals/run_eval.py`로 실행해도 `from services...`·`from evals...`가 잡히도록 ai-server 루트를 경로에 넣는다
sys.path.insert(0, str(EVAL_DIR.parent))

from evals.checks import (  # noqa: E402 — 위 경로 설정 이후에만 import 가능
    VERDICT_LABELS,
    TurnResult,
    call_key,
    check_case,
    estimate_cost,
    nearest_recording,
    parse_sse,
    stability_report,
    summarize,
    validate_case,
)

CASES_PATH = EVAL_DIR / "cases.json"
RECORDINGS_DIR = EVAL_DIR / "recordings"

# 외부 조회(Nest·Places·날씨·LLM)를 하는 tool만 녹화·재생한다.
# 나머지(propose_*·generate_full_itinerary·get_directions·evaluate_day_balance·get_trip_context)는
# 입력만으로 결과가 정해지는 로컬 계산이라 재생 때도 실제로 실행한다 — 녹화가 어긋날 일이 없다
EXTERNAL_TOOLS = ("search_places", "compare_places", "get_weather", "estimate_budget")

# 모델 단가 ($/1M 토큰, 입력·출력) — config.py 주석의 단가 기준. 새 모델을 비교하면 여기에 추가한다.
# 없는 모델은 비용 대신 "단가 미등록"으로 표시된다
PRICES: dict[str, tuple[float, float]] = {
    "gemini-3.8-flash": (1.50, 7.50),
    "gemini-3.5-flash-lite": (0.30, 2.50),
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "gemini-2.5-flash": (0.30, 2.50),
    "gemini-2.5-pro": (1.25, 10.00),
}

# ChatRequest로 넘길 문항 필드 — 나머지(id·category·expect·note)는 평가용 메타데이터
_REQUEST_FIELDS = (
    "message", "city", "day_plans", "history", "nearby_places", "nearby_category", "center_lat", "center_lng",
    "travel_style",
)
_REPLY_PREVIEW = 400

Executor = Callable[..., Awaitable[dict]]


def _load_settings() -> Any:
    """config.settings를 불러온다. 키가 없으면 ValidationError로 죽는 대신 안내 후 종료한다"""
    from pydantic import ValidationError

    try:
        from config import settings
    except ValidationError:
        print(
            "GEMINI_API_KEY가 없습니다. ai-server/.env에 GEMINI_API_KEY=... 를 넣고 다시 실행하세요.\n"
            "(이 평가는 실제 Gemini를 호출해 과금됩니다 — README의 비용 추정 참고)",
            file=sys.stderr,
        )
        sys.exit(2)
    return settings


class ToolTape:
    """외부 조회 tool의 녹화·재생기 — 문항 하나당 하나"""

    def __init__(self, mode: str, path: Path) -> None:
        self.mode = mode
        self.path = path
        self.recorded: list[dict] = []
        self.misses: list[str] = []
        # 정확히 같은 녹화가 없어 가까운 녹화로 대신한 호출 — 실패는 아니지만 결과에 남겨 비교할 때 본다
        self.loose: list[str] = []
        self._entries: list[dict] = []
        self._tape: dict[str, list[dict]] = {}
        if mode == "replay" and path.exists():
            data = json.loads(path.read_text(encoding="utf-8"))
            self._entries = data.get("calls", [])
            for entry in self._entries:
                self._tape.setdefault(call_key(entry["tool"], entry["args"]), []).append(entry)

    def wrap(self, name: str, real: Executor) -> Executor:
        async def recording(**kwargs: Any) -> dict:
            args = {k: v for k, v in kwargs.items() if k != "_day_plans"}
            try:
                result = await real(**kwargs)
            except Exception as e:
                self.recorded.append({"tool": name, "args": args, "exception": type(e).__name__})
                raise
            # 재생 키가 녹화 당시와 같아지도록 직렬화 가능한 모양으로 저장한다
            self.recorded.append({"tool": name, "args": json.loads(json.dumps(args, default=str)), "result": result})
            return result

        async def replaying(**kwargs: Any) -> dict:
            # 녹화는 JSON에서 읽은 값이라, 비교할 인자도 같은 모양으로 맞춘다
            plain = json.loads(json.dumps(kwargs, default=str))
            key = call_key(name, plain)
            entries = self._tape.get(key)
            if entries:
                # 같은 호출이 여러 번 녹화됐으면 순서대로, 다 쓰면 마지막 것을 반복한다
                entry = entries.pop(0) if len(entries) > 1 else entries[0]
            else:
                near = nearest_recording(name, plain, self._entries)
                if near is None:
                    self.misses.append(key)
                    # LLM에는 오류로 돌려 흐름은 끝까지 가게 하고, 채점에서 실패로 잡는다
                    return {"error": "녹화 없음 — 평가 재생 데이터에 없는 호출"}
                self.loose.append(key)
                entry = near
            if "exception" in entry:
                raise RuntimeError(f"녹화된 예외: {entry['exception']}")
            return entry["result"]

        return replaying if self.mode == "replay" else recording

    def save(self, case_id: str) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        doc = {"case_id": case_id, "recorded_at": datetime.now().isoformat(timespec="seconds"), "calls": self.recorded}
        self.path.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")


async def run_case(case: dict, mode: str, settings: Any) -> dict:
    """문항 하나를 돌려 결과 행(채점·토큰·지연 포함)을 만든다"""
    from core.models import ChatRequest
    from services import agent_service
    from services.agent_trace import AgentTrace
    from services.tools import TOOL_EXECUTORS

    captured: list[dict] = []
    flags: list[str] = []

    class CapturingTrace(AgentTrace):
        """턴 기록 문서(토큰·지연·flag)를 가로챈다 — Nest 전송은 agent_trace_enabled=False로 끈다"""

        def finish(self, outcome: str, **kwargs: Any) -> None:
            if not self.finished:
                captured.append(self.to_doc(
                    outcome, kwargs.get("reply", ""), kwargs.get("error_type"), kwargs.get("has_action", False),
                ))
                flags.extend(self.flags)
            super().finish(outcome, **kwargs)

    tape = ToolTape(mode, RECORDINGS_DIR / f"{case['id']}.json")
    executors = (
        {name: tape.wrap(name, TOOL_EXECUTORS[name]) for name in EXTERNAL_TOOLS if name in TOOL_EXECUTORS}
        if mode in ("record", "replay") else {}
    )

    row: dict[str, Any] = {"id": case["id"], "category": case.get("category", ""), "message": case["message"]}
    lines: list[str] = []
    started = time.monotonic()
    try:
        req = ChatRequest.model_validate({k: case[k] for k in _REQUEST_FIELDS if k in case})
        # TOOL_EXECUTORS는 agent_service·agent_reply가 같은 dict 객체를 공유하므로 제자리 교체 한 번이면 된다
        with patch.dict(TOOL_EXECUTORS, executors), \
             patch.object(agent_service, "AgentTrace", CapturingTrace), \
             patch.object(settings, "agent_trace_enabled", False):
            async for line in agent_service.agent_stream(req):
                lines.append(line)
        turn = parse_sse(lines)
    except Exception as e:  # 문항 하나의 예외가 전체 실행을 멈추지 않게 실패 행으로 남긴다
        turn = TurnResult(error=f"실행 예외 {type(e).__name__}: {e}")
    wall_ms = int((time.monotonic() - started) * 1000)

    turn.flags = flags
    turn.replay_misses = tape.misses
    failures = check_case(case["expect"], turn)

    doc = captured[0] if captured else {}
    tokens = doc.get("tokens") or {"byModel": [], "input": 0, "output": 0, "cached": 0}
    cost, unknown = estimate_cost(tokens.get("byModel", []), PRICES)

    if mode == "record":
        tape.save(case["id"])

    row.update({
        "passed": not failures,
        "failures": failures,
        "tools_called": turn.tools_called,
        "action": turn.action,
        "reply_preview": turn.reply[:_REPLY_PREVIEW],
        "reply_chars": len(turn.reply),
        "follow_ups": turn.follow_ups,
        "flags": flags,
        "loose_replays": tape.loose,
        "tokens": {k: tokens.get(k, 0) for k in ("input", "output", "cached")},
        "tokens_by_model": tokens.get("byModel", []),
        # 지연은 턴 기록 기준(agent_stream 내부 시작~종료). 기록이 없으면 바깥에서 잰 값
        "latency_ms": int(doc.get("latencyMs", wall_ms)),
        "cost_usd": round(cost, 6),
        "unpriced_models": unknown,
    })
    return row


def _load_cases(selected: list[str] | None) -> list[dict]:
    data = json.loads(CASES_PATH.read_text(encoding="utf-8"))
    cases: list[dict] = data["cases"]
    problems = {c.get("id", f"#{i}"): validate_case(c) for i, c in enumerate(cases)}
    problems = {k: v for k, v in problems.items() if v}
    ids = [c.get("id") for c in cases]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if problems or dupes:
        for cid, errs in problems.items():
            print(f"[문항 오류] {cid}: {'; '.join(errs)}", file=sys.stderr)
        if dupes:
            print(f"[문항 오류] 중복 id: {dupes}", file=sys.stderr)
        sys.exit(2)
    if selected:
        missing = sorted(set(selected) - set(ids))
        if missing:
            print(f"없는 문항 id: {missing}", file=sys.stderr)
            sys.exit(2)
        cases = [c for c in cases if c["id"] in selected]
    return cases


def _print_row(row: dict, run_label: str = "") -> None:
    mark = "PASS" if row["passed"] else "FAIL"
    t = row["tokens"]
    print(f"{mark} {row['id']:<28}{run_label} {row['latency_ms']:>6}ms  in:{t['input']:>6} out:{t['output']:>5}  "
          f"tools:{','.join(row['tools_called']) or '-'}")
    for reason in row["failures"]:
        print(f"      - {reason}")


def _print_summary(summary: dict, meta: dict) -> None:
    print("\n" + "=" * 72)
    print(f"모드 {meta['mode']} · 답변 {meta['reply_model']} · tool {meta['tool_model']}")
    print(f"통과 {summary['passed']}/{summary['total']} ({summary['pass_rate'] * 100:.1f}%)")
    for cat, b in sorted(summary["by_category"].items()):
        print(f"  {cat:<18} {b['passed']}/{b['total']}")
    ts, ta = summary["tokens_sum"], summary["tokens_avg"]
    print(f"토큰 합계 in:{ts['input']} out:{ts['output']} cached:{ts['cached']}  "
          f"평균 in:{ta['input']} out:{ta['output']}")
    print(f"지연 합계 {summary['latency_ms_sum']}ms · 평균 {summary['latency_ms_avg']}ms")
    print(f"추정 비용 ${summary['cost_usd_sum']} (문항당 ${summary['cost_usd_avg']}, 캐시 할인 미반영)")


def _print_stability(report: dict) -> None:
    print("-" * 72)
    print("반복 실행 분류")
    for verdict, label in VERDICT_LABELS.items():
        ids = report["by_verdict"][verdict]
        print(f"  {label} {len(ids)}문항")
        if verdict == "always_pass":
            continue  # 비교에 정보가 없는 묶음이라 id는 결과 JSON에만 남긴다
        for c in (c for c in report["cases"] if c["verdict"] == verdict):
            print(f"    {c['id']:<28} {c['passes']}/{c['runs']}")


async def _main(args: argparse.Namespace) -> int:
    settings = _load_settings()
    if args.reply_model:
        settings.agent_reply_model = args.reply_model
    if args.tool_model:
        settings.agent_tool_model = args.tool_model

    mode = "record" if args.record else "replay" if args.replay else "live"
    cases = _load_cases([c.strip() for c in args.cases.split(",") if c.strip()] if args.cases else None)

    rows: list[dict] = []
    # 순차 실행 — 병렬이면 지연 측정이 서로 섞이고 분당 호출 한도(429)에 걸린다
    for case in cases:
        for i in range(args.repeat):
            row = await run_case(case, mode, settings)
            row["run"] = i + 1
            _print_row(row, f" #{i + 1}" if args.repeat > 1 else "")
            rows.append(row)

    # 통과율·토큰·비용은 모든 실행을 합친 값이다(문항 수 × 반복 수)
    summary = summarize(rows)
    stability = stability_report(rows) if args.repeat > 1 else None
    meta = {
        "repeat": args.repeat,
        "mode": mode,
        "reply_model": settings.agent_reply_model,
        "tool_model": settings.agent_tool_model,
        "force_propose_model": settings.agent_force_propose_model,
        "run_at": datetime.now().isoformat(timespec="seconds"),
    }
    _print_summary(summary, meta)
    if stability:
        _print_stability(stability)
    unpriced = sorted({m for r in rows for m in r["unpriced_models"]})
    if unpriced:
        print(f"단가 미등록 모델(비용 제외): {unpriced} — run_eval.PRICES에 추가하세요")

    if args.out:
        out = Path(args.out)
        out.write_text(json.dumps({"meta": meta, "summary": summary, "stability": stability, "rows": rows}, ensure_ascii=False, indent=2),
                       encoding="utf-8")
        print(f"결과 저장: {out}")
    return 0 if summary["passed"] == summary["total"] else 1


def main() -> None:
    # Windows 콘솔 기본 인코딩(cp949)은 '—' 같은 문자를 못 써 --help·결과 출력에서 죽는다
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="챗봇 회귀 평가 (실제 Gemini 호출 — 과금)")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--record", action="store_true", help="외부 조회 tool 결과를 recordings/에 저장")
    group.add_argument("--replay", action="store_true", help="외부 조회 tool을 녹화로 대체")
    parser.add_argument("--cases", help="쉼표로 구분한 문항 id만 실행")
    parser.add_argument("--out", help="결과 JSON 경로 (예: evals/results.json)")
    parser.add_argument("--reply-model", help="답변 모델을 이번 실행만 바꾼다 (config 수정 없이 비교)")
    parser.add_argument("--repeat", type=int, default=1,
                        help="문항마다 N번 실행해 항상 실패·가끔 통과·항상 통과로 나눈다 (비용 N배)")
    parser.add_argument("--tool-model", help="tool 판단 모델을 이번 실행만 바꾼다")
    parser.add_argument("-v", "--verbose", action="store_true", help="agent 내부 로그(INFO) 출력")
    args = parser.parse_args()
    # 잘못된 인자는 설정 로드 전에 막는다
    if args.repeat < 1:
        parser.error("--repeat는 1 이상이어야 합니다")
    if args.repeat > 1 and args.record:
        # 녹화는 마지막 실행으로 덮어써져 반복이 의미 없다 — 녹화 후 --replay로 반복한다
        parser.error("--repeat는 --record와 함께 쓸 수 없습니다")

    # agent 로그는 문항마다 수십 줄이라 기본은 경고만 — 원인 추적 때만 -v
    logging.basicConfig(level=logging.INFO if args.verbose else logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    sys.exit(asyncio.run(_main(args)))


if __name__ == "__main__":
    main()
