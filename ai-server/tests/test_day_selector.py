"""하루 장소 선택(day_selector) — 개수가 시간 예산·속도·거리로 정해지는지 고정한다."""

import pytest

from services.day_selector import (
    PACES,
    TRANSIT_KMH,
    Candidate,
    apply_to_days,
    select_day,
    travel_min,
    match_must,
    select_generated_places,
    to_candidate,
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


@pytest.mark.parametrize("pace", ["relaxed", "normal", "packed"])
def test_시간이_남아도_속도별_하루_상한을_넘지_않는다(pace: str):
    pool = [cand(f"짧은곳{n}", stay=5, i=n, spread=0.0001) for n in range(20)]
    sel = select_day(pool, PACES[pace])
    assert len(sel.places) == PACES[pace].max_places


def test_대중교통_구간은_정류장까지_걷는_시간을_더한다():
    a = cand("출발", i=0, spread=0.03)
    b = cand("도착", i=1, spread=0.03)  # 약 3.3km — 걸어갈 거리가 아니다
    ride_only = 3.33 / TRANSIT_KMH * 60
    assert travel_min(a, b) >= ride_only + 20


def test_좌표가_없는_후보도_처리한다():
    pool = [Candidate(name=f"곳{n}", category="관광지", score=3, stay_min=60) for n in range(12)]
    sel = select_day(pool, PACES["normal"])
    assert 0 < len(sel.places) < 12


# ── 생성 응답 변환 ────────────────────────────────────────────────────────

def test_LLM_값이_범위를_벗어나면_강제로_맞춘다():
    c = to_candidate({"name": "곳", "category": "카페", "score": 99, "stay_min": 2000, "lat": 300, "lng": 10})
    assert c.score == 5
    assert c.stay_min == 240
    assert c.lat is None and c.lng is None


def test_LLM이_값을_빠뜨리면_카테고리_기본값을_쓴다():
    c = to_candidate({"name": "곳", "category": "식당"})
    assert c.score == 3
    assert c.stay_min == 70


def test_사용자가_말한_장소는_이름이_조금_달라도_must로_본다():
    places = [{"name": "도톤보리"}, {"name": "오사카 성 천수각"}]
    assert match_must(places, ["오사카성"]) == {1}


def test_한_글자_이름은_must로_보지_않는다():
    assert match_must([{"name": "오사카 성 천수각"}, {"name": "성"}], ["성"]) == set()
    # 후보 이름이 한 글자여도 아무 must에나 걸리지 않는다
    assert match_must([{"name": "역"}], ["오사카역"]) == set()


def test_일반어_must는_한_곳만_잡는다():
    places = [{"name": "블루보틀 카페"}, {"name": "카페 키츠네"}, {"name": "스타벅스 카페"}]
    assert match_must(places, ["카페"]) == {0}


def test_LLM이_소수나_문자열_점수를_줘도_생성이_깨지지_않는다():
    from core.models import GeneratedPlace
    places = [{"name": f"곳{n}", "category": "관광지", "reason": "-", "score": s, "stay_min": 45.5,
               "lat": BASE_LAT + n * STEP, "lng": BASE_LNG}
              for n, s in enumerate([4.5, "높음", None, 2.2, 5, 1, 3, 4, 2, 3, 3, 3])]
    picked, reserves = select_generated_places(places, "normal", [])
    for p in picked + reserves:
        GeneratedPlace(**p)  # 응답 모델 검증을 통과해야 한다
    assert {p["score"] for p in picked + reserves} <= {1, 2, 3, 4, 5}


def test_고르지_않는_날도_값을_정리한다():
    from core.models import GeneratedPlace
    days = [{"date": "d1", "places": [{"name": "곳", "category": "관광지", "reason": "-", "score": 4.5}]}]
    out = apply_to_days(days, "normal", {}, fixed_dates={"d1"}, move_dates=set())
    GeneratedPlace(**out[0]["places"][0])


def test_생성_응답을_고른_장소와_예비로_나누고_LLM_순서를_지킨다():
    places = [
        {"name": f"곳{n}", "category": cat, "score": sc, "stay_min": 90, "lat": BASE_LAT + n * STEP, "lng": BASE_LNG}
        for n, (cat, sc) in enumerate([("관광지", 2), ("식당", 4), ("관광지", 5), ("카페", 3), ("식당", 3),
                                       ("관광지", 1), ("관광지", 4), ("관광지", 5), ("관광지", 3), ("관광지", 2),
                                       ("관광지", 1), ("관광지", 2)])
    ]
    picked, reserves = select_generated_places(places, "relaxed", [])
    names = [p["name"] for p in places]
    assert [names.index(p["name"]) for p in picked] == sorted(names.index(p["name"]) for p in picked)
    assert reserves and len(picked) + len(reserves) == len(places)


def test_모르는_속도_이름은_보통으로_처리한다():
    places = [{"name": f"곳{n}", "category": "관광지", "lat": BASE_LAT + n * STEP, "lng": BASE_LNG} for n in range(12)]
    assert select_generated_places(places, "???", []) == select_generated_places(places, "normal", [])


# ── 날짜별 적용 ──────────────────────────────────────────────────────────

def _day(date: str, n: int = 12, with_hub: bool = False) -> dict:
    places = [{"name": f"{date}-곳{i}", "category": "관광지", "score": 3, "stay_min": 90,
               "lat": BASE_LAT + i * STEP, "lng": BASE_LNG} for i in range(n)]
    if with_hub:
        places.insert(0, {"name": "교토역", "category": "교통"})
    return {"date": date, "places": places}


def test_일반적인_날만_고르고_반나절·이동일은_그대로_둔다():
    days = [_day("d1"), _day("d2"), _day("d3", with_hub=True)]
    out = apply_to_days(days, "normal", {}, fixed_dates={"d2"}, move_dates={"d3"})
    assert len(out[0]["places"]) < 12 and out[0]["reserves"]
    names = lambda d: [p["name"] for p in d["places"]]  # noqa: E731
    assert names(out[1]) == names(days[1]) and out[1]["reserves"] == []
    assert names(out[2]) == names(days[2]) and out[2]["reserves"] == []


def test_도시를_옮기지_않는_날에_끼어든_교통_거점은_빼고_고른다():
    # 한 도시 여행인데 LLM이 역을 넣었다고 고르기를 건너뛰면 후보 14곳이 그대로 일정이 됐다
    days = [_day("d1", n=14, with_hub=True)]
    out = apply_to_days(days, "normal", {}, fixed_dates=set(), move_dates=set())
    assert all(p["category"] != "교통" for p in out[0]["places"] + out[0]["reserves"])
    assert len(out[0]["places"]) <= 8 and out[0]["reserves"]


def test_날짜에_지정한_장소는_그_날에만_필수로_본다():
    days = [_day("d1", n=14), _day("d2", n=14)]
    low = {"name": "지정명소", "category": "관광지", "score": 1, "stay_min": 200, "lat": BASE_LAT + 1, "lng": BASE_LNG}
    days[0]["places"].append(low)
    days[1]["places"].append(dict(low))
    out = apply_to_days(days, "relaxed", {"d1": ["지정명소"]}, set(), set())
    assert "지정명소" in [p["name"] for p in out[0]["places"]]
    assert "지정명소" not in [p["name"] for p in out[1]["places"]]
