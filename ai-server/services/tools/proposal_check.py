"""제안(추가·교체) 내용 검사 — 버튼이 되기 전에 일정과 맞는지 코드로 확인한다.

tool 판단 모델이 낸 제안은 형식만 맞으면 그대로 [적용] 버튼이 됐다. 이미 담긴 장소를 다시 넣거나,
없는 날짜·그 날에 없는 장소를 지우는 제안은 눌러도 아무 일도 없거나 엉뚱하게 적용된다.
어긋나면 사유를 error로 돌려 agent loop의 다음 단계에서 모델이 스스로 고치게 한다
(정렬의 hours_check와 같은 방식 — 정상일 때는 LLM 호출이 늘지 않는다).

일정 맥락(_day_plans)이 없으면 검사하지 않는다 — 맥락 없이 거부하면 제안 자체가 막힌다.
"""
import re

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# 이름 비교 전에 지우는 글자 — 띄어쓰기·괄호·구두점 차이는 같은 장소로 본다
_NAME_STRIP_RE = re.compile(r"[\s·\-_.,()\[\]'\"]+")
# 부분 일치로 볼 최소 길이(자) — 한 글자('성')까지 허용하면 무관한 장소가 걸린다
_MIN_PARTIAL_LEN = 2


def _norm(name: str) -> str:
    return _NAME_STRIP_RE.sub("", name).lower()


def _field(item: object, key: str) -> object:
    """ChatDayPlan·ChatPlaceBrief(객체)와 dict를 같이 읽는다."""
    return item.get(key) if isinstance(item, dict) else getattr(item, key, None)


def _place_names(day: object) -> list[str]:
    names: list[str] = []
    for p in _field(day, "places") or []:
        name = p if isinstance(p, str) else _field(p, "name")
        if isinstance(name, str) and name.strip():
            names.append(name.strip())
    return names


def _same_loosely(wanted: str, existing: str) -> bool:
    """지울 장소 찾기용 — 지울 이름이 일정의 장소 이름과 같거나 그 이름 안에 들어 있으면 같은 곳으로 본다.

    모델이 이름을 줄여 부르는 일이 잦다('니조' → '니조성'). 반대 방향(일정 이름이 지울 이름 안에)은 보지 않는다 —
    일정에 없는 '이치란 라멘 도톤보리점'을 지우려다 관광지 '도톤보리'가 지워졌다(2026-12-07 평가).
    클라이언트 [적용]도 같은 기준으로 지운다(ActionCard).
    """
    nw, ne = _norm(wanted), _norm(existing)
    if not nw or not ne:
        return False
    return nw == ne or (len(nw) >= _MIN_PARTIAL_LEN and nw in ne)


def check_date(date: str, day_plans: list | None) -> dict | None:
    """날짜가 일정 안에 있는지 — 문제없으면 None, 있으면 error 결과."""
    if not day_plans or not date:
        return None
    if not _DATE_RE.match(date):
        return {"error": "date는 YYYY-MM-DD 형식이어야 합니다"}
    dates = [str(_field(d, "date")) for d in day_plans]
    if date not in dates:
        return {"error": f"일정에 없는 날짜입니다: {date}", "hint": f"가능한 날짜: {', '.join(dates)}"}
    return None


def split_existing(places: list[dict], day_plans: list | None) -> tuple[list[dict], list[str]]:
    """추가할 장소를 (새 장소, 이미 일정에 있어 뺀 이름)으로 나눈다.

    여행 전체를 본다 — 다른 날에 이미 있는 곳을 또 추천하는 것이 가장 흔한 실수다(시스템 지시의 '중복 제외').
    일부러 다시 넣는 경우(같은 식당 재방문·다른 날로 옮기기)는 호출 쪽이 allow_existing으로 건너뛴다.
    여기는 정확히 같은 이름만 뺀다 — 부분 일치로 빼면 일정에 '도톤보리'가 있을 때
    '이치란 라멘 도톤보리점'까지 막힌다(멀쩡한 추천을 거부하는 쪽이 더 나쁘다).
    제안 안에서 같은 이름이 두 번 나와도 하나만 남긴다.
    """
    seen = {_norm(n) for d in (day_plans or []) for n in _place_names(d)}
    fresh: list[dict] = []
    skipped: list[str] = []
    for p in places:
        key = _norm(p["name"])
        if key in seen:
            skipped.append(p["name"])
            continue
        seen.add(key)
        fresh.append(p)
    return fresh, skipped


def all_existing_error(skipped: list[str]) -> dict:
    return {
        "error": f"이미 일정에 있는 장소입니다: {', '.join(skipped)}",
        "hint": (
            "일정에 없는 다른 장소로 다시 제안하세요. 사용자가 이 장소를 한 번 더 넣거나 "
            "다른 날로 옮겨 달라고 직접 말한 경우에만 allow_existing=true로 다시 호출하세요."
        ),
    }


def is_true(value: object) -> bool:
    """tool 인자의 참·거짓 — 모델이 true를 글자("true")로 줄 때가 있다."""
    return value is True or str(value).strip().lower() == "true"


def match_removals(
    remove_names: list[str], date: str, day_plans: list | None,
) -> tuple[list[str], list[str], dict | None]:
    """지울 이름을 그 날 일정의 실제 이름으로 바꾼다 — (실제 이름, 못 찾은 이름, error 결과).

    하나도 못 찾으면 error. 다른 날에 있는 장소면 그 날짜를 알려 줘 date를 고치게 한다.
    date가 비면(모델이 날짜를 못 정한 경우 — 사용자가 카드에서 고른다) 모든 날에서 찾는다.
    """
    if not day_plans or not remove_names:
        return remove_names, [], None
    by_date = {str(_field(d, "date")): _place_names(d) for d in day_plans}
    day_names = by_date.get(date, []) if date else [n for names in by_date.values() for n in names]
    matched: list[str] = []
    missing: list[str] = []
    for wanted in remove_names:
        hits = [n for n in day_names if _same_loosely(wanted, n)]
        if not hits:
            missing.append(wanted)
        for hit in hits:
            if hit not in matched:
                matched.append(hit)
    if matched:
        return matched, missing, None

    elsewhere = [
        f"{wanted}은(는) {other} 일정에 있습니다"
        for wanted in missing
        for other, names in by_date.items()
        if other != date and any(_same_loosely(wanted, n) for n in names)
    ]
    hint = " / ".join(elsewhere) + " — date를 확인하세요" if elsewhere else (
        f"{date or '전체'} 일정: {', '.join(day_names) or '장소 없음'} — 이 안에서 고르세요"
    )
    return [], missing, {"error": f"일정에 없는 장소입니다: {', '.join(missing)}", "hint": hint}
