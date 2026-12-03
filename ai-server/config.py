from typing import Literal

from pydantic_settings import BaseSettings

# Gemini 3 추론 깊이 — 오타면 첫 호출이 아니라 기동 시점에 실패하도록 허용 값을 고정
ThinkingLevel = Literal["minimal", "low", "medium", "high"]

class Settings(BaseSettings):
    gemini_api_key: str
    # NestJS → ai-server 내부 호출 인증용 — 외부에서 직접 호출 차단
    internal_secret: str = ""
    # Gemini 호출 타임아웃(초) — 응답 지연 시 사용자 대기 상한
    # chat: 빠른 응답 기대 / generate: 다날짜 생성으로 더 여유 / sort: 빠른 정렬
    llm_timeout_chat: int = 30
    llm_timeout_generate: int = 60
    # sort: 35 → 45초. (2.5 Flash 시절) thinking 폭주로 35초 초과 시 DeadlineExceeded 발생하던 문제 완화
    llm_timeout_sort: int = 45
    # 이동수단 추정용 — 정렬과 분리한 별도 경량 호출. 좌표 배열만 받아 구간별 수단을 분류한다
    llm_timeout_transit: int = 30
    # 일반 LLM 작업(대화·자동생성·정렬·이동수단·예산) 모델 — 예전 gemini-2.5-flash와 단가가 같다($0.30/$2.50).
    # 2026-12-01부터 Google이 2.5-flash를 이 모델로 대신 처리하므로 실제 동작도 그대로다
    llm_light_model: str = "gemini-3.5-flash-lite"
    # 정렬·이동수단의 추론 깊이 — Gemini 3은 토큰 수(thinking_budget) 대신 단계로 정한다.
    # 기본값(minimal)은 동선 품질 저하 우려, 무제한은 타임아웃 위험 — 예전 512 상한과 같은 뜻으로 low
    sort_thinking_level: ThinkingLevel = "low"
    transit_thinking_level: ThinkingLevel = "low"
    # Agent loop가 NestJS place-search tool을 호출할 때 사용 — 로컬 개발 폴백 포함
    nest_url: str = "http://localhost:3001"
    # 에이전트 턴 기록(궤적 + 토큰 사용량) — Nest 내부 엔드포인트로 보내 MongoDB에 저장.
    # ToolSmith식 '실패 궤적 캐기'와 토큰 비용 계측의 재료. 끄면 로그 한 줄만 남긴다
    agent_trace_enabled: bool = True
    # 하이브리드 모델 — tool 호출(JSON 생성)은 가장 싼 모델, 사용자가 읽는 최종 답변만 상위 모델
    # tool 판단: 2.5-flash-lite($0.10/$0.40)는 Gemini API에서 종료 일정이 없고 3.x 후속(3.5-flash-lite, $0.30/$2.50)보다
    #   훨씬 싸다 — step마다 호출되는 자리라 그대로 둔다. 종료 공지가 나면 llm_light_model로 옮긴다
    agent_tool_model: str = "gemini-2.5-flash-lite"
    # 답변: 2026-12-01부터 2.5-pro를 대신 처리하던 모델을 직접 지정 — 지금 품질 그대로, 이름 종료 위험 제거.
    #   단가 $1.50/$7.50(2026년 말까지 반값) — 2.5-pro($1.25/$10)보다 입력은 비싸고 출력은 싸서,
    #   입력이 출력의 10배를 넘을 때만 더 비싸다. 답변 입력은 _to_reply_messages로 줄여 둔 상태
    agent_reply_model: str = "gemini-3.8-flash"
    # 답변 추론 깊이 — 기본값(모델 자율)은 tool 없는 짧은 질문에도 13초가량 생각하고 출력 3,700토큰을 냈다(2026-12-03 운영).
    #   추론 토큰도 출력 요금이고 첫 글자가 늦다. 무거운 판단(검색·분석)은 tool이 이미 끝내 넘기므로 답변은 low로 충분
    agent_reply_thinking_level: ThinkingLevel = "low"
    # 버튼(propose/generate) 누락 보정 전용 모델 — 정상 tool 판단은 Lite로 싸게 가되,
    # Lite가 propose를 빠뜨려 [적용]/[생성] 버튼이 안 뜬 드문 경우에만 이 모델로 한 번 더 강제한다.
    # 예전 2.5-flash와 같은 단가 — 비용 증가는 보정이 필요했던 호출로 한정된다
    agent_force_propose_model: str = "gemini-3.5-flash-lite"
    agent_force_propose_thinking_level: ThinkingLevel = "low"
    # tool 판단용 thinking 토큰 상한 — Lite로 낮춘 만큼 화살표 다도시 매핑·귀국일 _skip 같은
    # 결정적 판단의 안정성을 위해 약간의 추론은 허용한다. sort와 동일하게 폭주만 차단하는 낮은 값
    agent_tool_thinking_budget: int = 512
    # tool 판단 temperature — "어떤 tool을 부를지"는 결정적 작업이라 낮게 고정해 엉뚱한 tool·
    # 버튼 누락·다도시 매핑 흔들림을 줄인다 (0.7은 판단을 불안정하게 만듦).
    # Gemini 3 모델은 temperature를 받지 않으므로(고정 샘플링) 2.5인 tool 판단 모델에만 쓴다
    agent_tool_temperature: float = 0.2
    # Agent loop 한 대화당 tool 호출 step 상한 — 무한 루프·비용 폭주 방지
    # 5 → 8로 상향: 다중 도시 일정 분석(evaluate+search+propose) 시 step 부족 문제 해결
    agent_max_steps: int = 8

    class Config:
        env_file = ".env"

settings = Settings()


def nest_headers() -> dict[str, str]:
    """ai-server → Nest 내부 호출 헤더. Nest는 이 secret이 검증된 요청을 전역 rate limit에서 제외한다
    (ai-server는 IP가 하나라 모든 사용자의 tool 호출이 한 버킷을 나눠 쓰게 되기 때문)."""
    headers = {"Content-Type": "application/json"}
    if settings.internal_secret:
        headers["X-Internal-Secret"] = settings.internal_secret
    return headers
