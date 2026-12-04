"""generate_full_itinerary 입력 정리 — LLM이 준 날짜별 도시를 믿지 않고 형식을 강제하는지 고정한다."""

import pytest

from services.tools.generate_full_itinerary import execute_generate_full_itinerary


@pytest.mark.asyncio
async def test_목록_형식의_날짜별_도시를_날짜_도시_매핑으로_돌려준다():
    out = await execute_generate_full_itinerary(
        day_cities=[{"date": "2027-01-14", "city": "오사카"}, {"date": "2027-01-15", "city": "교토→오사카"}],
    )
    assert out["day_cities"] == {"2027-01-14": "오사카", "2027-01-15": "교토→오사카"}


@pytest.mark.asyncio
async def test_예전_객체_형식도_받는다():
    out = await execute_generate_full_itinerary(day_cities={"2027-01-14": "오사카"})
    assert out["day_cities"] == {"2027-01-14": "오사카"}


@pytest.mark.asyncio
async def test_날짜가_아니거나_도시가_빈_항목은_버린다():
    # 평가에서 tool 판단 모델이 {"FF": "value"}를 낸 적이 있다 — 날짜 아닌 키가 생성으로 새면 안 된다
    out = await execute_generate_full_itinerary(
        day_cities=[{"date": "FF", "city": "value"}, {"date": "2027-01-14", "city": "  "},
                    {"city": "교토"}, "오사카", {"date": "2027-01-15", "city": "교토"}],
    )
    assert out["day_cities"] == {"2027-01-15": "교토"}


@pytest.mark.asyncio
async def test_형식이_엉뚱하면_빈_매핑():
    out = await execute_generate_full_itinerary(day_cities="오사카")  # type: ignore[arg-type]
    assert out["day_cities"] == {}
