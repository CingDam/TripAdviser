"""하루 장소 선택 — 시간 예산 안에서 점수가 높은 후보를 담는다(오리엔티어링 문제의 탐욕 근사).

LLM은 후보(취향 점수·체류 시간·대략 좌표)만 주고, 하루에 몇 곳을 넣을지는 여기서 정한다.
LLM에게 개수를 맡기면 '힐링'·'많이' 같은 글자 해석에 따라 개수가 흔들렸다.

흐름
1. 꼭 넣을 것(사용자가 말한 장소 → 식당 2곳·카페 1곳 할당)을 먼저 넣는다 — 시간이 넘쳐도 빼지 않는다
2. 나머지를 점수 높은 순으로, 지금 동선에서 시간이 가장 적게 늘어나는 자리에 끼워 본다
   (최소 비용 삽입). 하루 가용 시간을 넘지 않으면 넣고, 넘으면 건너뛴다
3. 고르지 못한 후보는 점수순 예비로 돌려준다 — 장소 확인(Places)에 실패하면 이걸로 채운다

외부 호출이 없는 순수 함수라 결과가 입력만으로 정해진다(테스트로 고정).
"""

from dataclasses import dataclass, field

from core.geo import haversine_km

MEAL = "식당"
CAFE = "카페"
MEAL_QUOTA = 2
CAFE_QUOTA = 1
# 후보가 아무리 가까워도 하루에 이보다 많이 넣지 않는다 — 9~10곳을 넘으면 사람이 따라가기 어렵다
MAX_PLACES_PER_DAY = 10

# 직선거리 → 이동 시간 추정. 걷는 거리면 도보, 넘으면 대중교통(대기·환승 고정 10분)
# client utils/dayLoad.ts의 전철 추정(35km/h+10분)보다 보수적으로 잡는다 — 직선거리는 실제 경로보다 짧다
WALK_MAX_KM = 1.0
WALK_KMH = 4.0
TRANSIT_KMH = 25.0
TRANSIT_FIXED_MIN = 10.0
# 좌표를 모르는 후보 사이 이동 — 도시 안 평균적인 한 구간으로 본다
UNKNOWN_TRAVEL_MIN = 20.0


@dataclass(frozen=True)
class Pace:
    # 하루 가용 시간(분) — 첫 장소 도착부터 마지막 장소를 떠날 때까지
    budget_min: float
    # 체류 시간 배율 — 여유로우면 한 곳에 오래 머문다
    stay_scale: float


PACES: dict[str, Pace] = {
    "relaxed": Pace(budget_min=10 * 60, stay_scale=1.25),  # 10시~20시
    "normal": Pace(budget_min=12 * 60, stay_scale=1.0),    # 9시~21시
    "packed": Pace(budget_min=13 * 60, stay_scale=0.85),   # 8시 30분~21시 30분
}


@dataclass(frozen=True)
class Candidate:
    name: str
    category: str
    score: int          # 취향 점수 1~5 — LLM이 style·must_visit에 맞춰 매긴다
    stay_min: float     # 예상 체류 시간(분)
    lat: float | None = None
    lng: float | None = None
    must: bool = False  # 사용자가 직접 말한 장소 — 시간이 넘쳐도 넣는다


@dataclass
class Selection:
    places: list[Candidate]                                # 동선 순서
    reserves: list[Candidate] = field(default_factory=list)  # 점수 높은 순
    total_min: float = 0.0


def travel_min(a: Candidate, b: Candidate) -> float:
    if a.lat is None or a.lng is None or b.lat is None or b.lng is None:
        return UNKNOWN_TRAVEL_MIN
    km = haversine_km(a.lat, a.lng, b.lat, b.lng)
    if km <= WALK_MAX_KM:
        return km / WALK_KMH * 60
    return km / TRANSIT_KMH * 60 + TRANSIT_FIXED_MIN


def day_minutes(route: list[Candidate], pace: Pace) -> float:
    stay = sum(c.stay_min * pace.stay_scale for c in route)
    move = sum(travel_min(a, b) for a, b in zip(route, route[1:]))
    return stay + move


def _cheapest_insert(route: list[Candidate], c: Candidate) -> list[Candidate]:
    # 모든 자리에 넣어 보고 이동 시간이 가장 적게 늘어나는 자리를 고른다 — 후보가 15곳 안팎이라 O(n²)로 충분
    best: list[Candidate] | None = None
    best_move = float("inf")
    for i in range(len(route) + 1):
        trial = route[:i] + [c] + route[i:]
        move = sum(travel_min(a, b) for a, b in zip(trial, trial[1:]))
        if move < best_move:
            best, best_move = trial, move
    return best if best is not None else [c]


def _by_score(cands: list[Candidate]) -> list[Candidate]:
    # 점수가 같으면 LLM이 준 순서를 유지한다(sorted는 안정 정렬)
    return sorted(cands, key=lambda c: -c.score)


def select_day(candidates: list[Candidate], pace: Pace) -> Selection:
    pool = list(candidates)
    route: list[Candidate] = []

    def take(c: Candidate) -> None:
        nonlocal route
        pool.remove(c)
        route = _cheapest_insert(route, c)

    # 1. 꼭 넣을 것 — 사용자가 말한 장소, 그다음 식사·카페 할당(이미 must로 들어간 만큼은 뺀다)
    for c in [c for c in pool if c.must]:
        take(c)
    for category, quota in ((MEAL, MEAL_QUOTA), (CAFE, CAFE_QUOTA)):
        have = sum(1 for c in route if c.category == category)
        for c in _by_score([c for c in pool if c.category == category])[: max(0, quota - have)]:
            take(c)

    # 2. 나머지 — 점수순으로, 시간 예산 안에 들어가면 넣는다
    for c in _by_score(list(pool)):
        if len(route) >= MAX_PLACES_PER_DAY:
            break
        trial = _cheapest_insert(route, c)
        if day_minutes(trial, pace) <= pace.budget_min:
            pool.remove(c)
            route = trial

    return Selection(places=route, reserves=_by_score(pool), total_min=day_minutes(route, pace))


def trim_to_budget(route: list[Candidate], pace: Pace) -> list[Candidate]:
    """실제 좌표로 다시 계산해 시간이 넘치면 점수 낮은 선택 장소부터 뺀다.

    LLM이 준 대략 좌표가 틀려 실제 동선이 길어진 경우용. 꼭 넣을 것(must·식사·카페 할당)은 빼지 않는다.
    """
    kept = list(route)
    protected = _protected(kept)
    while day_minutes(kept, pace) > pace.budget_min:
        optional = [c for c in kept if c not in protected]
        if not optional:
            break
        worst = min(reversed(optional), key=lambda c: c.score)  # 점수가 같으면 뒤쪽(나중에 담긴 쪽)부터
        kept.remove(worst)
    return kept


def _protected(route: list[Candidate]) -> list[Candidate]:
    keep = [c for c in route if c.must]
    for category, quota in ((MEAL, MEAL_QUOTA), (CAFE, CAFE_QUOTA)):
        have = sum(1 for c in keep if c.category == category)
        keep += _by_score([c for c in route if c.category == category and c not in keep])[: max(0, quota - have)]
    return keep
