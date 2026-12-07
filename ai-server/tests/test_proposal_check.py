"""추가·교체 제안의 내용 검사 — 일정과 어긋난 제안이 버튼이 되지 않는지 고정한다.

LLM은 부르지 않는다. tool 판단 모델이 낼 법한 잘못된 인자를 직접 넣어,
error로 돌아가는지(= 버튼이 안 생기고 모델이 다시 고를 기회를 얻는지)만 본다.
"""
import pytest

from core.models import ChatDayPlan
from services.agent_reply import _build_action
from services.tools.propose_add_places import execute_propose_add_places
from services.tools.propose_replace_places import execute_propose_replace_places

DAYS = [
    ChatDayPlan(date="2027-01-14", places=["오사카 성", "도톤보리"]),
    ChatDayPlan(date="2027-01-15", places=[{"name": "우메다 공중정원"}, {"name": "햅파이브"}]),
]
RAMEN = {"name": "이치란 라멘 도톤보리점", "category": "식당"}


# ── 추가 제안 ──

@pytest.mark.asyncio
async def test_새_장소_추가는_그대로_버튼이_된다():
    result = await execute_propose_add_places(places=[RAMEN], date="2027-01-14", _day_plans=DAYS)
    action = _build_action([result])
    assert action is not None and [p.name for p in action.places] == ["이치란 라멘 도톤보리점"]
    assert action.target_date == "2027-01-14" and "skipped_existing" not in result


@pytest.mark.asyncio
async def test_이미_있는_장소만_제안하면_오류로_돌려_버튼을_만들지_않는다():
    result = await execute_propose_add_places(
        places=[{"name": "오사카성", "category": "관광지"}], date="2027-01-15", _day_plans=DAYS,
    )
    assert "error" in result and "proposal_type" not in result
    assert _build_action([result]) is None


@pytest.mark.asyncio
async def test_일부만_겹치면_겹친_장소를_빼고_제안한다():
    result = await execute_propose_add_places(
        places=[{"name": "도톤보리", "category": "관광지"}, RAMEN], date="2027-01-14", _day_plans=DAYS,
    )
    assert [p["name"] for p in result["places"]] == ["이치란 라멘 도톤보리점"]
    assert result["count"] == 1 and result["skipped_existing"] == ["도톤보리"]


@pytest.mark.asyncio
async def test_이름이_일부만_겹치는_다른_장소는_막지_않는다():
    # 일정에 '도톤보리'가 있어도 '…도톤보리점'은 다른 곳이다 — 부분 일치로 막으면 멀쩡한 추천이 사라진다
    result = await execute_propose_add_places(places=[RAMEN], _day_plans=DAYS)
    assert result["count"] == 1


@pytest.mark.asyncio
async def test_같은_장소를_두_번_제안하면_하나만_남긴다():
    result = await execute_propose_add_places(places=[RAMEN, dict(RAMEN)], date="2027-01-14", _day_plans=DAYS)
    assert result["count"] == 1


@pytest.mark.asyncio
async def test_추가_날짜가_일정에_없으면_오류와_함께_가능한_날짜를_알려준다():
    result = await execute_propose_add_places(places=[RAMEN], date="2027-02-01", _day_plans=DAYS)
    assert "error" in result and "2027-01-14" in result["hint"]


@pytest.mark.asyncio
async def test_날짜_형식이_틀리면_오류():
    result = await execute_propose_add_places(places=[RAMEN], date="2일차", _day_plans=DAYS)
    assert "error" in result


@pytest.mark.asyncio
async def test_일정_맥락이_없으면_검사하지_않는다():
    result = await execute_propose_add_places(
        places=[{"name": "오사카 성", "category": "관광지"}], date="2027-02-01",
    )
    assert result["proposal_type"] == "add" and result["count"] == 1


@pytest.mark.asyncio
async def test_사용자가_다시_넣어_달라고_한_장소는_allow_existing으로_통과한다():
    # 같은 식당 재방문·다른 날로 옮기기 — 검사가 정당한 요청까지 막으면 안 된다
    result = await execute_propose_add_places(
        places=[{"name": "도톤보리", "category": "관광지"}], date="2027-01-15", allow_existing=True, _day_plans=DAYS,
    )
    assert result["proposal_type"] == "add" and result["count"] == 1


# ── 교체 제안 ──

@pytest.mark.asyncio
async def test_교체는_지울_이름을_일정의_실제_이름으로_바꿔_버튼이_된다():
    result = await execute_propose_replace_places(
        date="2027-01-15", remove_names=["우메다공중정원"],
        add_places=[{"name": "아베노 하루카스", "category": "관광지"}], _day_plans=DAYS,
    )
    action = _build_action([result])
    assert action is not None and action.remove_names == ["우메다 공중정원"]
    assert [p.name for p in action.places] == ["아베노 하루카스"]


@pytest.mark.asyncio
async def test_줄여_부른_이름도_그_날_장소를_찾는다():
    result = await execute_propose_replace_places(date="2027-01-15", remove_names=["공중정원"], _day_plans=DAYS)
    assert result["remove_names"] == ["우메다 공중정원"]


@pytest.mark.asyncio
async def test_일정_이름을_품은_긴_이름으로_일정의_장소를_지우지_않는다():
    # 2026-12-07 평가 — "점심 말고 저녁" 정정에서 일정에 없는 이치란을 지우려다 관광지 '도톤보리'가 지워질 뻔했다
    result = await execute_propose_replace_places(
        date="2027-01-14", remove_names=[RAMEN["name"]],
        add_places=[{"name": "치보 도톤보리점", "category": "식당"}], _day_plans=DAYS,
    )
    assert "error" in result and "proposal_type" not in result


@pytest.mark.asyncio
async def test_그_날에_없는_장소를_지우려_하면_오류로_돌리고_있는_날짜를_알려준다():
    result = await execute_propose_replace_places(date="2027-01-14", remove_names=["우메다 공중정원"], _day_plans=DAYS)
    assert "error" in result and "proposal_type" not in result
    assert "2027-01-15" in result["hint"]


@pytest.mark.asyncio
async def test_어디에도_없는_장소를_지우려_하면_그_날_장소_목록을_알려준다():
    result = await execute_propose_replace_places(date="2027-01-14", remove_names=["교토 타워"], _day_plans=DAYS)
    assert "error" in result and "오사카 성" in result["hint"]


@pytest.mark.asyncio
async def test_지울_이름_일부만_없으면_있는_것만_지우고_빠진_것을_알린다():
    result = await execute_propose_replace_places(
        date="2027-01-15", remove_names=["햅파이브", "교토 타워"], _day_plans=DAYS,
    )
    assert result["remove_names"] == ["햅파이브"] and result["skipped_missing"] == ["교토 타워"]
    assert result["remove_count"] == 1


@pytest.mark.asyncio
async def test_대신_넣을_장소가_전부_일정에_있으면_삭제만_남기지_않고_오류():
    result = await execute_propose_replace_places(
        date="2027-01-15", remove_names=["햅파이브"],
        add_places=[{"name": "도톤보리", "category": "관광지"}], _day_plans=DAYS,
    )
    assert "error" in result and "proposal_type" not in result


@pytest.mark.asyncio
async def test_삭제만_하는_제안은_그대로_통과한다():
    result = await execute_propose_replace_places(date="2027-01-15", remove_names=["햅파이브"], _day_plans=DAYS)
    action = _build_action([result])
    assert action is not None and action.remove_names == ["햅파이브"] and action.places == []


@pytest.mark.asyncio
async def test_날짜를_못_정한_교체는_모든_날에서_찾아_통과한다():
    # date가 비면 사용자가 카드에서 날짜를 고른다 — 빈 날짜를 '그 날 장소 없음'으로 거부하면 안 된다
    result = await execute_propose_replace_places(date="", remove_names=["햅파이브"], _day_plans=DAYS)
    assert result["proposal_type"] == "replace" and result["remove_names"] == ["햅파이브"]


@pytest.mark.asyncio
async def test_날짜를_못_정했어도_어디에도_없는_장소면_오류():
    result = await execute_propose_replace_places(date="", remove_names=["교토 타워"], _day_plans=DAYS)
    assert "error" in result


@pytest.mark.asyncio
async def test_교체_날짜가_일정에_없으면_오류():
    result = await execute_propose_replace_places(date="2027-02-01", remove_names=["햅파이브"], _day_plans=DAYS)
    assert "error" in result
