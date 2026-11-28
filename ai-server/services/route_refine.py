"""AI 정렬 결과의 '같은 시간대 안' 순서를 이동거리 기준으로 보정한다.

AI는 시간대(오전·점심…)와 역 위치 같은 의미 판단을 맡고, 거리 계산은 코드가 한다.
LLM은 공간 추론이 약해 같은 시간대 안에서 지그재그가 생기곤 하는데, 이 단계가 그걸 펴 준다.

보수적으로 동작한다 — 사용자가 보는 결과가 AI 결과보다 나빠지지 않게:
- 시간대 구간의 경계와 순서는 그대로 둔다 (점심 식당이 오후로 밀리는 일 없음)
- 역·공항 같은 교통 거점이 낀 구간은 건드리지 않는다 (AI가 '다음 장소 직전'에 둔 의미를 보존)
- 구간 앞뒤 장소를 고정 끝점으로 두고 전수 탐색해, 총 이동거리가 MIN_GAIN_KM 이상 줄 때만 교체
"""
from __future__ import annotations

import itertools

from core.geo import haversine_km, is_hub
from core.models import SortedPlace

# 이보다 덜 줄면 원래(AI) 순서 유지 — 미세 차이로 순서가 흔들리는 것을 막는다
MIN_GAIN_KM = 0.3
# 구간 길이 상한 — 7! = 5040 순열이면 즉시 끝난다. 그 이상은 드물고 그대로 둔다
MAX_RUN = 7


def _dist(a: SortedPlace, b: SortedPlace) -> float:
    return haversine_km(a.place.location.lat, a.place.location.lng, b.place.location.lat, b.place.location.lng)


def _path_km(seq: list[SortedPlace], before: SortedPlace | None, after: SortedPlace | None) -> float:
    full = ([before] if before else []) + seq + ([after] if after else [])
    return sum(_dist(full[i], full[i + 1]) for i in range(len(full) - 1))


def refine_within_slots(places: list[SortedPlace]) -> tuple[list[SortedPlace], float]:
    """반환: (보정된 순서, 줄어든 총 이동거리 km)."""
    result = list(places)
    saved = 0.0
    i = 0
    while i < len(result):
        j = i
        while j + 1 < len(result) and result[j + 1].time_slot == result[i].time_slot:
            j += 1
        run = result[i:j + 1]
        if 2 <= len(run) <= MAX_RUN and not any(is_hub(p.place.types) for p in run):
            before = result[i - 1] if i > 0 else None
            after = result[j + 1] if j + 1 < len(result) else None
            current = _path_km(run, before, after)
            best, best_km = run, current
            for perm in itertools.permutations(run):
                km = _path_km(list(perm), before, after)
                if km < best_km:
                    best, best_km = list(perm), km
            if current - best_km >= MIN_GAIN_KM:
                result[i:j + 1] = best
                saved += current - best_km
        i = j + 1
    return result, saved
