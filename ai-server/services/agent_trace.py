"""에이전트 한 턴 기록 — 실패 궤적 + 토큰 사용량.

목적
- ToolSmith 1단계(실패 궤적 캐기)의 재료: 어떤 질문에 어떤 tool을 어떤 인자로 불렀고,
  어디서 보정·실패 신호(_force_propose, 약속 문구 제거, max_steps, tool 오류 등)가 났는지.
- 토큰 비용 계측: 모델별 입력·출력·캐시 적중 토큰. Gemini 암묵적 캐싱이 실제로 먹히는지
  (input_token_details.cache_read) 이 값으로 처음 확인할 수 있다.

저장은 Nest 내부 엔드포인트(POST /api/internal/agent-traces)로 보내 MongoDB에 넣는다.
ai-server는 DB 연결이 없고, Nest는 이미 Atlas를 쓰고 있어 새 환경변수가 필요 없다.
기록 실패가 사용자 응답을 막거나 늦추면 안 되므로 전송은 백그라운드 태스크 + 짧은 타임아웃,
예외는 전부 삼킨다.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from typing import Any

import httpx
from langchain_core.callbacks import UsageMetadataCallbackHandler

from config import nest_headers, settings

logger = logging.getLogger(__name__)

# 저장 크기 상한 — 문서 하나가 커지지 않게 질문·인자·답변을 자른다
_QUESTION_MAX = 2000
_ARGS_MAX = 500
_REPLY_PREVIEW_MAX = 300
_SAVE_TIMEOUT_S = 3.0

# create_task 결과를 붙잡아 두지 않으면 GC로 중간에 사라질 수 있다
_pending: set[asyncio.Task] = set()


def _clip(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[:limit] + "…"


class AgentTrace:
    def __init__(self, question: str, city: str, history_turns: int, day_count: int) -> None:
        self._started = time.monotonic()
        self._finished = False
        # 요청마다 새 LLM 인스턴스에 callbacks로 붙인다 — 모델 이름별로 사용량이 합산된다
        # (helper 안의 ainvoke·astream 호출까지 코드 수정 없이 잡힌다)
        self.usage = UsageMetadataCallbackHandler()
        self.question = _clip(question, _QUESTION_MAX)
        self.city = city
        self.history_turns = history_turns
        self.day_count = day_count
        self.tool_calls: list[dict[str, Any]] = []
        self.flags: list[str] = []
        self.steps = 0

    @property
    def finished(self) -> bool:
        return self._finished

    def flag(self, name: str) -> None:
        if name not in self.flags:
            self.flags.append(name)

    def tool_call(
        self,
        step: int,
        name: str,
        args: dict,
        *,
        summary: str = "",
        ok: bool = True,
        cached: bool = False,
        error: str | None = None,
    ) -> None:
        self.steps = max(self.steps, step)
        try:
            args_text = json.dumps(args, ensure_ascii=False, sort_keys=True, default=str)
        except Exception:
            args_text = str(args)
        self.tool_calls.append({
            "step": step,
            "name": name,
            "args": _clip(args_text, _ARGS_MAX),
            "summary": _clip(summary, 200),
            "ok": ok,
            "cached": cached,
            "error": error,
        })
        if error:
            self.flag("tool_error" if error != "unknown_tool" else "unknown_tool")
        elif not ok:
            self.flag("tool_not_ok")

    def _tokens(self) -> tuple[list[dict], dict]:
        per_model = []
        total = {"input": 0, "output": 0, "cached": 0}
        for model, u in (self.usage.usage_metadata or {}).items():
            details = u.get("input_token_details") or {}
            row = {
                "model": model,
                "input": int(u.get("input_tokens", 0) or 0),
                "output": int(u.get("output_tokens", 0) or 0),
                "cached": int(details.get("cache_read", 0) or 0),
            }
            per_model.append(row)
            for k in total:
                total[k] += row[k]
        return per_model, total

    def to_doc(self, outcome: str, reply: str, error_type: str | None, has_action: bool) -> dict:
        per_model, total = self._tokens()
        return {
            "question": self.question,
            "city": self.city,
            "historyTurns": self.history_turns,
            "dayCount": self.day_count,
            "outcome": outcome,  # done | max_steps | error | aborted
            "errorType": error_type,
            "steps": self.steps,
            "toolCalls": self.tool_calls,
            "flags": self.flags,
            "hasAction": has_action,
            "replyPreview": _clip(reply, _REPLY_PREVIEW_MAX),
            "replyLength": len(reply),
            "tokens": {"byModel": per_model, **total},
            "latencyMs": int((time.monotonic() - self._started) * 1000),
        }

    def finish(
        self,
        outcome: str,
        *,
        reply: str = "",
        error_type: str | None = None,
        has_action: bool = False,
    ) -> None:
        """턴 종료 — 로그 한 줄 + (설정 시) 백그라운드 저장. 두 번 불려도 한 번만 처리."""
        if self._finished:
            return
        self._finished = True
        try:
            doc = self.to_doc(outcome, reply, error_type, has_action)
            t = doc["tokens"]
            # 저장이 꺼져 있거나 실패해도 Railway 로그만으로 비용 추이를 볼 수 있게 한 줄 남긴다
            logger.info(
                "agent trace — outcome:%s steps:%d tools:%d flags:%s tokens in:%d out:%d cached:%d %dms",
                outcome, doc["steps"], len(self.tool_calls), ",".join(self.flags) or "-",
                t["input"], t["output"], t["cached"], doc["latencyMs"],
            )
            if settings.agent_trace_enabled:
                task = asyncio.get_running_loop().create_task(_save(doc))
                _pending.add(task)
                task.add_done_callback(_pending.discard)
        except Exception as e:  # 기록은 부가 기능 — 어떤 경우에도 응답 흐름을 깨지 않는다
            logger.warning("agent trace 처리 실패 — error:%s", type(e).__name__)


async def _save(doc: dict) -> None:
    try:
        async with httpx.AsyncClient(timeout=_SAVE_TIMEOUT_S) as client:
            res = await client.post(
                f"{settings.nest_url}/api/internal/agent-traces", json=doc, headers=nest_headers(),
            )
            if res.status_code >= 400:
                logger.warning("agent trace 저장 실패 — status:%d", res.status_code)
    except Exception as e:
        logger.warning("agent trace 저장 실패 — error:%s", type(e).__name__)
