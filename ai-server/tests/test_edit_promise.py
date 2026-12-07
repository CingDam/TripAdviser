"""버튼 없이 일정 변경을 약속하는 답변 감지 — 놓치면 사용자는 약속만 받고 누를 버튼이 없다"""
import pytest

from services.agent_reply import _promises_edit


@pytest.mark.parametrize("text", [
    "첫날 일정에서 **니조성**을 제외해 드릴게요.",
    "아라시야마를 빼 드릴게요.",
    "저녁 식사로 이치란 도톤보리점으로 일정을 조정해 드릴게요.",
    "도톤보리 방문 동선에 이어지도록 변경해 두었으니 확인해 보세요.",
    "2일차에 추가해드릴게요.",
])
def test_변경_약속을_잡는다(text: str) -> None:
    assert _promises_edit(text)


@pytest.mark.parametrize("text", [
    "니조성은 오전에 가면 한산해요.",
    "아라시야마는 서쪽 끝이라 첫날 동선에서 빼는 걸 권해요.",  # 권유는 약속이 아니다
    "추가하고 싶은 곳이 있으면 말씀해 주세요.",
    # 조건부 제안 — 요청하지 않은 변경을 강제로 만들면 안 된다
    "원하시면 2일차에 추가해 드릴게요.",
    "마음에 드시면 저녁 식당으로 바꿔 드릴게요!",
    "정성을 담아 드릴게요.",
])
def test_정보_답변과_권유는_약속으로_보지_않는다(text: str) -> None:
    assert not _promises_edit(text)


def test_조건부_제안이_있어도_다른_문장의_약속은_잡는다() -> None:
    assert _promises_edit("니조성을 제외해 드릴게요. 원하시면 금각사도 빼 드릴게요.")
