"""챗봇 tool 계약 — 새 tool은 이 형태 하나만 export하면 agent loop 수정 없이 붙는다(OCP).

- schema: Gemini function declaration (name 필드가 곧 tool 이름)
- execute: async (…인자, **_) -> dict. **_로 주입 컨텍스트(city·좌표·_day_plans)를 흡수한다
- label: 실행 중 UI에 보여줄 한국어 라벨
- summarize: 실행 결과 → (ThinkingBox에 보여줄 짧은 요약, 성공 여부). 결과에 "error"가 있으면
  agent_service가 공통 처리하므로 여기서는 정상 결과만 다룬다
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Awaitable, Callable


def _done(_: dict) -> tuple[str, bool]:
    return "완료", True


@dataclass(frozen=True)
class ToolSpec:
    schema: dict
    execute: Callable[..., Awaitable[dict]]
    label: str
    summarize: Callable[[dict], tuple[str, bool]] = _done

    @property
    def name(self) -> str:
        return self.schema["name"]


ToolResult = dict[str, Any]
