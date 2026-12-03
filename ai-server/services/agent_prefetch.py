"""챗봇 tool 미리 실행(speculative execution) — tool 판단 LLM이 생각하는 동안 확실한 조회를 먼저 돌린다.

한 턴은 tool 판단 LLM(약 2~3초)이 tool을 고른 뒤에야 tool을 실행한다. 질문만 봐도 어떤 조회를
할지 거의 확실한 경우 LLM 판단과 동시에 그 조회를 시작해 두고, LLM이 실제로 같은 호출을 하면
결과를 바로 쓴다. LLM 호출은 늘지 않고, 헛짚은 조회만 비용이 되므로 예측은 보수적으로 한다.

- 대상은 PREFETCHABLE_TOOLS(읽기 전용 외부 조회)뿐 — 상태를 바꾸거나 제안을 만드는 tool,
  내부에서 LLM을 부르는 tool은 어떤 질문에도 미리 실행하지 않는다
- 결과는 LLM의 실제 호출이 같은 tool·같은 인자일 때만 쓴다 (다르면 버리고 정상 실행)
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from core.models import ChatDayPlan

logger = logging.getLogger(__name__)

# 미리 실행해도 되는 tool — 읽기 전용 조회만.
# get_weather: Open-Meteo(무료). search_places: Google Places Nearby(유료)라 아래 조건을 더 좁게 건다
PREFETCHABLE_TOOLS = frozenset({"get_weather", "search_places"})

# get_weather가 받는 날짜 범위와 같다(오늘~6일 뒤) — 범위 밖은 tool이 즉시 에러를 내 미리 돌릴 이득이 없다
WEATHER_FORECAST_DAYS = 7
# 한 질문에서 미리 조회할 날짜 상한 — "1·2·3일차 날씨"처럼 여러 날을 물어도 이 이상은 LLM 판단에 맡긴다
MAX_WEATHER_DATES = 3

# "비"·"눈" 단독은 비용·비교·눈치 등과 겹쳐 오탐이 많다 — 날씨를 뜻하는 조사·동사가 붙을 때만 본다
_WEATHER_RE = re.compile(
    r"날씨|기온|우산|강수|예보|"
    r"비\s?(?:가|와|오|올|소식)|눈\s?(?:이\s?오|와|올)|"
    r"춥|추울|추워|덥|더울|더워"
)
_ISO_DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")
_NTH_DAY_RE = re.compile(r"(\d{1,2})\s*일차")
_FIRST_DAY_RE = re.compile(r"첫\s?날|첫째\s?날")
_LAST_DAY_RE = re.compile(r"마지막\s?날")

# 카테고리가 확실한 키워드만 — search_places 스키마의 category enum 값과 맞춘다.
# 관광지·쇼핑·자연·문화는 표현이 넓어("가볼 만한 곳" 등) 헛짚기 쉬워 넣지 않았다
_CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "식당": ("맛집", "식당", "음식점", "레스토랑", "밥집"),
    "카페": ("카페", "커피", "디저트"),
}


@dataclass(frozen=True)
class PrefetchCall:
    """미리 실행할 tool 호출 하나 — args는 LLM이 보낼 인자 형태(컨텍스트 주입 전)."""

    name: str
    args: dict


def match_key(name: str, args: dict) -> tuple[str, str]:
    """예측 호출과 LLM 호출을 비교하는 키.

    빈 문자열·None 인자는 지운다 — search_places의 keyword=""는 생략과 같은 뜻이라
    LLM이 빈 keyword를 채워 보내도 같은 호출로 본다. 그 외 차이는 모두 다른 호출이다.
    """
    cleaned = {k: v for k, v in args.items() if v not in ("", None)}
    return name, json.dumps(cleaned, sort_keys=True, ensure_ascii=False)


def _weather_dates(message: str, day_plans: list[ChatDayPlan], today: date) -> list[str]:
    """날씨를 물은 날짜 — 질문에서 날짜를 확실히 집을 수 있을 때만.

    LLM에게는 오늘 날짜를 주지 않으므로 "오늘·내일"은 LLM이 어떤 날짜를 넣을지 알 수 없어 예측하지 않는다.
    'N일차'는 프롬프트 규칙과 같이 day_plans를 날짜순으로 세어 환산한다.
    """
    plan_dates = sorted({dp.date for dp in day_plans})
    found: list[str] = list(_ISO_DATE_RE.findall(message))
    for m in _NTH_DAY_RE.finditer(message):
        n = int(m.group(1))
        if 1 <= n <= len(plan_dates):
            found.append(plan_dates[n - 1])
    if plan_dates and _FIRST_DAY_RE.search(message):
        found.append(plan_dates[0])
    if plan_dates and _LAST_DAY_RE.search(message):
        found.append(plan_dates[-1])
    # 날짜 언급이 없어도 하루짜리 일정이면 그 날을 물은 것으로 본다 — 여러 날이면 어느 날인지 몰라 건너뛴다
    if not found and len(plan_dates) == 1:
        found.append(plan_dates[0])

    last_day = today + timedelta(days=WEATHER_FORECAST_DAYS - 1)
    dates: list[str] = []
    for d in found:
        try:
            parsed = datetime.strptime(d, "%Y-%m-%d").date()
        except ValueError:
            continue
        if today <= parsed <= last_day and d not in dates:
            dates.append(d)
    return dates[:MAX_WEATHER_DATES]


def _search_category(message: str) -> str | None:
    """카테고리가 하나로 확실할 때만 반환 — "맛집이랑 카페"처럼 둘 이상이면 LLM 판단에 맡긴다."""
    hits = [cat for cat, words in _CATEGORY_KEYWORDS.items() if any(w in message for w in words)]
    return hits[0] if len(hits) == 1 else None


def predict_tool_calls(
    message: str,
    day_plans: list[ChatDayPlan],
    center_lat: float | None,
    center_lng: float | None,
    today: date,
) -> list[PrefetchCall]:
    """질문만 보고 LLM이 거의 확실히 할 조회를 예측한다 (PREFETCHABLE_TOOLS 안에서만)."""
    calls: list[PrefetchCall] = []
    if _WEATHER_RE.search(message):
        calls.extend(PrefetchCall("get_weather", {"date": d}) for d in _weather_dates(message, day_plans, today))

    # Places는 유료 — 좌표가 있을 때만. 좌표가 없으면 tool이 도시명 폴백을 쓰는데,
    # 그 경로는 LLM이 다른 도시를 짚을 여지가 있어 미리 돌리지 않는다
    category = _search_category(message)
    if category and center_lat is not None and center_lng is not None:
        calls.append(PrefetchCall("search_places", {"category": category}))
    return calls


Executor = Callable[..., Awaitable[dict]]


async def _run_quietly(name: str, executor: Executor, kwargs: dict) -> dict | None:
    """미리 실행 — 예외를 삼키고 None을 돌려준다.

    실패한 미리 실행이 턴을 막으면 안 되고, 결과를 안 쓴 채 버려진 task의 예외가
    "never retrieved" 경고로 새지 않게 여기서 끝낸다. None이면 쓰는 쪽이 정상 실행한다.
    """
    try:
        return await executor(**kwargs)
    except Exception as e:  # 미리 실행 실패는 정상 실행으로 대체되므로 어떤 예외든 삼킨다
        logger.info("tool 미리 실행 실패 — name:%s error:%s", name, type(e).__name__)
        return None


async def await_or_execute(task: asyncio.Task[dict | None], executor: Executor, kwargs: dict) -> dict:
    """미리 실행 결과를 기다리고, 실패(None)였으면 그때 정상 실행한다."""
    result = await task
    if result is None:
        return await executor(**kwargs)
    return result


class Prefetcher:
    """한 턴의 미리 실행 task 묶음 — 시작·소비(take)·턴 종료 정리를 맡는다."""

    def __init__(self) -> None:
        self._tasks: dict[tuple[str, str], asyncio.Task[dict | None]] = {}
        self.hits = 0

    def start(self, calls: list[PrefetchCall], executors: dict[str, Executor], context: dict) -> None:
        """예측 호출들을 백그라운드로 시작한다. context는 agent가 주입하는 좌표·도시명 등."""
        for call in calls:
            executor = executors.get(call.name)
            # 허용 목록 밖은 예측 함수가 실수로 내보내도 여기서 한 번 더 막는다
            if call.name not in PREFETCHABLE_TOOLS or executor is None:
                continue
            key = match_key(call.name, call.args)
            if key in self._tasks:
                continue
            kwargs = {**context, **call.args}
            self._tasks[key] = asyncio.create_task(_run_quietly(call.name, executor, kwargs))

    def take(self, name: str, args: dict) -> asyncio.Task[dict | None] | None:
        """LLM의 실제 호출과 같은 미리 실행이 있으면 꺼내 준다(한 번만)."""
        task = self._tasks.pop(match_key(name, args), None)
        if task is not None:
            self.hits += 1
        return task

    def close(self) -> int:
        """쓰이지 않은 task를 취소하고 그 수를 돌려준다 — 턴 종료(finally)에서 부른다."""
        unused = len(self._tasks)
        for task in self._tasks.values():
            if not task.done():
                task.cancel()
        self._tasks.clear()
        return unused
