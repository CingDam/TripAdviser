"""422 로그 요약 — 어느 필드가 걸렸는지는 남기고 입력값은 남기지 않는다."""

from pydantic import ValidationError

from core.models import ChatRequest
from fastapi.exceptions import RequestValidationError
from main import validation_summary


def test_걸린_필드_위치와_규칙만_남기고_입력값은_남기지_않는다():
    secret_text = "내 예약번호 1234"
    try:
        ChatRequest(message=secret_text * 100, city="오사카")
    except ValidationError as e:
        summary = validation_summary(RequestValidationError(e.errors()))
    assert "message" in summary and "string_too_long" in summary
    assert secret_text not in summary
