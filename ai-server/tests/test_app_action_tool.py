"""propose_app_action — 화면 동작 제안의 입력 검증과 버튼(ChatAction) 변환을 고정한다."""

import pytest

from core.models import ChatDayPlan
from services.agent_reply import _build_action
from services.tools.propose_app_action import execute_propose_app_action

DAYS = [ChatDayPlan(date="2027-01-14", places=["오사카 성"]), ChatDayPlan(date="2027-01-15", places=["USJ"])]


@pytest.mark.asyncio
async def test_정렬_제안은_날짜와_함께_버튼이_된다():
    result = await execute_propose_app_action(action="sort_day", date="2027-01-15", _day_plans=DAYS)
    action = _build_action([result])
    assert action is not None and action.app_action is not None
    assert (action.app_action.type, action.app_action.date) == ("sort_day", "2027-01-15")
    assert action.places == [] and action.generate is None


@pytest.mark.asyncio
async def test_모르는_동작은_오류로_돌려_버튼을_만들지_않는다():
    result = await execute_propose_app_action(action="delete_all", date="2027-01-15", _day_plans=DAYS)
    assert "error" in result and "proposal_type" not in result


@pytest.mark.asyncio
async def test_날짜_형식이_틀리면_오류():
    result = await execute_propose_app_action(action="sort_day", date="2일차", _day_plans=DAYS)
    assert "error" in result


@pytest.mark.asyncio
async def test_일정에_없는_날짜면_오류():
    result = await execute_propose_app_action(action="sort_day", date="2027-02-01", _day_plans=DAYS)
    assert "error" in result
