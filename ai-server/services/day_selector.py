"""하루 장소 선택 — 시간 예산 안에서 점수가 높은 후보를 담는다(오리엔티어링 문제의 탐욕 근사).

LLM은 후보(취향 점수·체류 시간·대략 좌표)만 주고, 하루에 몇 곳을 넣을지는 여기서 정한다.
LLM에게 개수를 맡기면 '힐링'·'많이' 같은 글자 해석에 따라 개수가 흔들렸다.

흐름
1. 꼭 넣을 것(사용자가 말한 장소 → 식당 2곳·카페 1곳 할당)을 먼저 넣는다 — 시간이 넘쳐도 빼지 않는다
2. 나머지를 점수 높은 순으로, 지금 동선에서 시간이 가장 적게 늘어나는 자리에 끼워 본다
   (최소 비용 삽입). 하루 가용 시간을 넘지 않으면 넣고, 넘으면 건너뛴다
3. 고르지 못한 후보는 점수순 예비로 돌려준다 — 장소 확인(Places)에 실패하면 클라이언트가 이걸로 채운다

외부 호출이 없는 순수 함수라 결과가 입력만으로 정해진다(테스트로 고정).
"""

from dataclasses import dataclass, field

from core.geo import haversine_km

MEAL = "식당"
CAFE = "카페"
MEAL_QUOTA = 2
CAFE_QUOTA = 1
# 직선거리 → 이동 시간 추정. 걷는 거리면 도보, 넘으면 대중교통
# client utils/dayLoad.ts의 전철 추정(35km/h+10분)보다 보수적으로 잡는다 — 직선거리는 실제 경로보다 짧다
WALK_MAX_KM = 1.0
WALK_KMH = 4.0
TRANSIT_KMH = 25.0
# 대중교통 한 구간의 고정 시간 = 대기·환승 10분 + 정류장까지 오가며 걷는 10분.
# 걷는 시간을 빼면 화면에 정류장이 끼는 구간마다 시간이 남는 것으로 계산돼 장소를 더 담았다
TRANSIT_FIXED_MIN = 20.0
# 좌표를 모르는 후보 사이 이동 — 도시 안 평균적인 한 구간으로 본다
UNKNOWN_TRAVEL_MIN = 20.0


@dataclass(frozen=True)
class Pace:
    # 하루 가용 시간(분) — 첫 장소 도착부터 마지막 장소를 떠날 때까지
    budget_min: float
    # 체류 시간 배율 — 여유로우면 한 곳에 오래 머문다
    stay_scale: float
    # 시간이 남아도 넘지 않는 하루 장소 수 — 화면에는 대중교통 구간마다 정류장이 더 끼어,
    # 알차게 10곳이면 정류장까지 15~20줄이 됐다
    max_places: int


PACES: dict[str, Pace] = {
    "relaxed": Pace(budget_min=10 * 60, stay_scale=1.25, max_places=6),  # 10시~20시
    "normal": Pace(budget_min=12 * 60, stay_scale=1.0, max_places=8),    # 9시~21시
    "packed": Pace(budget_min=13 * 60, stay_scale=0.85, max_places=9),   # 8시 30분~21시 30분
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
        if len(route) >= pace.max_places:
            break
        trial = _cheapest_insert(route, c)
        if day_minutes(trial, pace) <= pace.budget_min:
            pool.remove(c)
            route = trial

    return Selection(places=route, reserves=_by_score(pool), total_min=day_minutes(route, pace))


# ── 생성 응답(dict) ↔ 후보 변환 ────────────────────────────────────────────

# LLM이 체류 시간을 빠뜨리거나 엉뚱한 값을 줄 때 쓰는 카테고리별 기본값(분)
DEFAULT_STAY_MIN: dict[str, float] = {
    "식당": 70, "카페": 45, "관광지": 90, "쇼핑": 75, "자연": 90, "문화": 80,
}
FALLBACK_STAY_MIN = 80.0  # 위 표에 없는 카테고리
STAY_RANGE = (20.0, 240.0)
SCORE_RANGE = (1, 5)
DEFAULT_SCORE = 3
# must 매칭에 쓰는 이름의 최소 길이 — '성'·'역' 같은 한 글자는 아무 장소에나 걸린다
MUST_MIN_LEN = 2


def _num(v: object) -> float | None:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def _norm(text: str) -> str:
    return text.strip().lower().replace(" ", "")


def to_candidate(place: dict[str, object], must: bool = False) -> Candidate:
    """생성 응답의 장소 하나를 후보로 바꾼다 — LLM 값은 믿지 않고 범위를 강제한다."""
    category = str(place.get("category", "")).strip()
    score = _num(place.get("score"))
    stay = _num(place.get("stay_min"))
    lat, lng = _num(place.get("lat")), _num(place.get("lng"))
    if lat is None or lng is None or not (-90 <= lat <= 90 and -180 <= lng <= 180):
        lat = lng = None
    return Candidate(
        name=str(place.get("name", "")).strip(),
        category=category,
        score=int(round(min(max(score if score is not None else DEFAULT_SCORE, SCORE_RANGE[0]), SCORE_RANGE[1]))),
        stay_min=min(max(stay if stay is not None else DEFAULT_STAY_MIN.get(category, FALLBACK_STAY_MIN),
                         STAY_RANGE[0]), STAY_RANGE[1]),
        lat=lat,
        lng=lng,
        must=must,
    )


def match_must(places: list[dict[str, object]], must_names: list[str]) -> set[int]:
    """필수 방문 이름마다 후보 하나만 must로 고른다(LLM이 쓴 순서상 첫 번째).

    사용자가 말한 이름과 LLM이 쓴 정식 이름이 조금 다를 수 있다('오사카성' ↔ '오사카 성 천수각') —
    공백을 빼고 한쪽이 다른 쪽을 포함하면 같은 곳으로 본다. 이름 하나당 한 곳만 고르는 이유는
    '카페'·'공원' 같은 일반어가 그 단어가 든 후보 전부를 must로 만들어 하루를 채우지 않게 하기 위해서다.
    """
    keys = [_norm(str(p.get("name", ""))) for p in places]
    picked: set[int] = set()
    for m in map(_norm, must_names):
        if len(m) < MUST_MIN_LEN:
            continue
        for i, k in enumerate(keys):
            if i not in picked and len(k) >= MUST_MIN_LEN and (m in k or k in m):
                picked.add(i)
                break
    return picked


def _clean(place: dict[str, object], c: Candidate) -> dict[str, object]:
    # 응답에도 정리한 값을 싣는다 — LLM의 4.5·"높음" 같은 값이 그대로 나가면 응답 모델 검증에서 생성 전체가 실패한다
    out = {k: v for k, v in place.items() if k not in ("score", "stay_min", "lat", "lng")}
    out.update(score=c.score, stay_min=int(round(c.stay_min)))
    if c.lat is not None and c.lng is not None:
        out.update(lat=c.lat, lng=c.lng)
    return out


def select_generated_places(places: list[dict[str, object]], pace_name: str,
                            must_names: list[str]) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    """생성 응답의 하루 후보 → (고른 장소, 예비 장소). 고른 장소는 LLM이 쓴 순서(시간 흐름)를 지킨다."""
    pace = PACES.get(pace_name, PACES["normal"])
    must_idx = match_must(places, must_names)
    cands = [to_candidate(p, i in must_idx) for i, p in enumerate(places)]
    sel = select_day(cands, pace)
    chosen = {id(c) for c in sel.places}
    cleaned = {id(c): _clean(p, c) for p, c in zip(places, cands)}
    picked = [cleaned[id(c)] for c in cands if id(c) in chosen]
    return picked, [cleaned[id(c)] for c in sel.reserves]

TRANSIT_CATEGORY = "교통"


def apply_to_days(day_plans: list[dict[str, object]], pace_name: str, must_by_date: dict[str, list[str]],
                  fixed_dates: set[str], move_dates: set[str]) -> list[dict[str, object]]:
    """날짜별로 후보를 골라 places·reserves를 채운다.

    고르지 않고 LLM 결과를 그대로 두는 날:
    - fixed_dates — 반나절·귀국일·이동일. 가용 시간이 이미 정해진 규칙(프롬프트 9-1)으로 장소 수가 정해진다
    - move_dates — 도시를 옮기는 날. 교통 거점의 위치가 동선의 뼈대라 시간 예산 삽입이 거점을 흩뜨린다

    그 밖의 날에 LLM이 교통 거점을 끼워 넣었으면(한 도시 여행인데 '시즈오카역' 등) 빼고 고른다.
    예전엔 교통 거점이 있기만 하면 고르지 않아 후보 14곳이 그대로 일정이 됐다(2026-12-04 운영)
    """
    out = []
    for dp in day_plans:
        places = dp.get("places", [])
        if dp.get("date") not in fixed_dates and dp.get("date") not in move_dates:
            places = [p for p in places if p.get("category") != TRANSIT_CATEGORY]
            dp = {**dp, "places": places}
        if dp.get("date") in fixed_dates or dp.get("date") in move_dates:
            # 고르지 않는 날도 값은 정리한다 — 소수·문자열 점수가 응답 검증에서 생성 전체를 깨뜨린다
            out.append({**dp, "places": [_clean(p, to_candidate(p)) for p in places], "reserves": []})
            continue
        picked, reserves = select_generated_places(places, pace_name, must_by_date.get(dp.get("date", ""), []))
        out.append({**dp, "places": picked, "reserves": reserves})
    return out
