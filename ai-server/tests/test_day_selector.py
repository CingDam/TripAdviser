"""하루 장소 선택(day_selector) — 개수가 시간 예산·속도·거리로 정해지는지 고정한다."""

from services.day_selector import (
    MAX_PLACES_PER_DAY,
    PACES,
    Candidate,
    select_day,
    trim_to_budget,
)

# 도심 한 구역 — 위도 0.005도(약 550m)씩 떨어진 격자
BASE_LAT, BASE_LNG = 35.0, 135.0
STEP = 0.005


def cand(name: str, category: str = "관광지", score: int = 3, stay: float = 90,
         i: int = 0, must: bool = False, spread: float = STEP) -> Candidate:
    return Candidate(name=name, category=category, score=score, stay_min=stay,
                     lat=BASE_LAT + i * spread, lng=BASE_LNG, must=must)


def city_pool(spread: float = STEP) -> list[Candidate]:
    pool = [
        cand("식당A", "식당", 4, 60, 0, spread=spread),
        cand("식당B", "식당", 3, 60, 1, spread=spread),
        cand("식당C", "식당", 2, 60, 2, spread=spread),
        cand("카페A", "카페", 4, 45, 3, spread=spread),
        cand("카페B", "카페", 2, 45, 4, spread=spread),
    ]
    pool += [cand(f"관광지{n}", "관광지", 5 - n % 3, 90, 5 + n, spread=spread) for n in range(10)]
    return pool


def test_보통_속도의_도심이면_7에서_9곳을_고른다():
    sel = select_day(city_pool(), PACES["normal"])
    assert 7 <= len(sel.places) <= 9
    assert sel.total_min <= PACES["normal"].budget_min


def test_속도가_빠를수록_더_많이_담는다():
    pool = city_pool()
    counts = [len(select_day(pool, PACES[p]).places) for p in ("relaxed", "normal", "packed")]
    assert counts[0] < counts[1] < counts[2]


def test_장소가_멀리_흩어지면_적게_담는다():
    near = select_day(city_pool(STEP), PACES["normal"])
    far = select_day(city_pool(0.05), PACES["normal"])  # 약 5.5km 간격
    assert len(far.places) < len(near.places)


def test_식당_2곳과_카페_1곳은_항상_들어간다():
    sel = select_day(city_pool(0.05), PACES["relaxed"])
    cats = [c.category for c in sel.places]
    assert cats.count("식당") >= 2
    assert cats.count("카페") >= 1


def test_사용자가_말한_장소는_점수가_낮고_시간이_넘쳐도_넣는다():
    pool = city_pool() + [cand("꼭갈곳", score=1, stay=600, i=30, must=True)]
    sel = select_day(pool, PACES["normal"])
    assert "꼭갈곳" in [c.name for c in sel.places]


def test_고르지_못한_후보는_점수_높은_순으로_예비가_된다():
    sel = select_day(city_pool(), PACES["relaxed"])
    scores = [c.score for c in sel.reserves]
    assert sel.reserves and scores == sorted(scores, reverse=True)
    assert not set(c.name for c in sel.reserves) & set(c.name for c in sel.places)


def test_하루_상한을_넘지_않는다():
    pool = [cand(f"짧은곳{n}", stay=5, i=n, spread=0.0001) for n in range(20)]
    sel = select_day(pool, PACES["packed"])
    assert len(sel.places) == MAX_PLACES_PER_DAY


def test_좌표가_없는_후보도_처리한다():
    pool = [Candidate(name=f"곳{n}", category="관광지", score=3, stay_min=60) for n in range(12)]
    sel = select_day(pool, PACES["normal"])
    assert 0 < len(sel.places) < 12


def test_실제_좌표로_넘치면_점수_낮은_선택_장소부터_뺀다():
    sel = select_day(city_pool(), PACES["normal"])
    # 확인해 보니 실제로는 다들 멀리 떨어져 있었다(LLM 좌표가 틀림)
    moved = [Candidate(c.name, c.category, c.score, c.stay_min, c.lat * 1.0 + k * 0.05 if c.lat else None,
                       c.lng, c.must) for k, c in enumerate(sel.places)]
    kept = trim_to_budget(moved, PACES["normal"])
    removed = [c for c in moved if c not in kept]
    assert removed
    # 식사·카페 할당은 보호되고, 빠진 곳은 남은 관광지보다 점수가 높지 않다
    assert all(c.category == "관광지" for c in removed)
    assert max(c.score for c in removed) <= min(c.score for c in kept if c.category == "관광지")
    cats = [c.category for c in kept]
    assert cats.count("식당") >= 2 and cats.count("카페") >= 1


def test_시간_안이면_trim은_아무것도_빼지_않는다():
    sel = select_day(city_pool(), PACES["normal"])
    assert trim_to_budget(sel.places, PACES["normal"]) == sel.places
