"""챗봇 요청 검증 — 긴 대화 기록이 요청 전체를 422로 막지 않는지

2026-12-03 운영: 답변 모델이 1,000자 넘는 답을 내자, 그 답이 history에 실린 다음 질문부터 매번 422가 났다.
"""
import pytest
from pydantic import ValidationError

from core.models import HISTORY_TEXT_MAX, ChatHistory, ChatRequest


def test_long_history_text_is_clipped_not_rejected():
    """상한을 넘는 기록은 잘라서 받는다 — 거부하면 대화가 끊긴다"""
    turn = ChatHistory(role="ai", text="가" * (HISTORY_TEXT_MAX + 500))
    assert len(turn.text) == HISTORY_TEXT_MAX


def test_request_with_long_ai_reply_in_history_is_accepted():
    req = ChatRequest(
        message="다음 질문",
        city="시즈오카",
        history=[{"role": "user", "text": "추천해줘"}, {"role": "ai", "text": "나" * 3000}],
    )
    assert len(req.history[1].text) == HISTORY_TEXT_MAX


def test_short_history_text_is_kept_as_is():
    assert ChatHistory(role="user", text="짧은 질문").text == "짧은 질문"


def test_message_over_limit_is_still_rejected():
    """질문 본문은 자르지 않고 거부한다 — 사용자가 쓴 내용을 조용히 버리지 않는다(클라이언트가 상한을 맞춘다)"""
    with pytest.raises(ValidationError):
        ChatRequest(message="다" * 501, city="시즈오카")
