from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    gemini_api_key: str
    # NestJS → ai-server 내부 호출 인증용 — 외부에서 직접 호출 차단
    internal_secret: str = ""
    # Gemini 호출 타임아웃(초) — 응답 지연 시 사용자 대기 상한
    # chat: 빠른 응답 기대 / generate: 다날짜 생성으로 더 여유 / sort: 빠른 정렬
    llm_timeout_chat: int = 30
    llm_timeout_generate: int = 60
    # sort: 35 → 45초. Flash thinking 폭주로 35초 초과 시 DeadlineExceeded 발생하던 문제 완화
    llm_timeout_sort: int = 45
    # 정렬용 thinking 토큰 상한 — Gemini 2.5 Flash가 10개+ 장소 동선 최적화 시
    # thinking을 무제한 생성하다 타임아웃되던 것을 제한. 0(완전 끄기)은 동선 품질 저하 우려가 있어
    # 기본 추론은 유지하는 낮은 고정값 사용
    sort_thinking_budget: int = 512
    # 이동수단 추정용 — 정렬과 분리한 별도 경량 호출. 좌표 배열만 받아 구간별 수단을 분류하는
    # 단순 작업이라 정렬보다 타임아웃·추론을 더 짧게 잡는다 (정렬 본 작업의 추론 예산을 침범하지 않으려 분리)
    llm_timeout_transit: int = 30
    transit_thinking_budget: int = 256
    # Agent loop가 NestJS place-search tool을 호출할 때 사용 — 로컬 개발 폴백 포함
    nest_url: str = "http://localhost:3001"
    # 에이전트 턴 기록(궤적 + 토큰 사용량) — Nest 내부 엔드포인트로 보내 MongoDB에 저장.
    # ToolSmith식 '실패 궤적 캐기'와 토큰 비용 계측의 재료. 끄면 로그 한 줄만 남긴다
    agent_trace_enabled: bool = True
    # 하이브리드 모델 — tool 호출(JSON 생성)은 빠르고 싼 Flash-Lite, 사용자가 읽는 최종 답변만 Pro
    # tool 판단은 "어떤 tool을 부를지" JSON 결정만이라 Lite로 충분 — 답변 품질은 Pro가 담당
    # Lite는 Flash 대비 입력 단가 약 1/3 — multi-step 대화에서 step마다 호출되므로 절감폭이 크다
    agent_tool_model: str = "gemini-2.5-flash-lite"
    agent_reply_model: str = "gemini-2.5-pro"
    # 버튼(propose/generate) 누락 보정 전용 모델 — 정상 tool 판단은 Lite로 싸게 가되,
    # Lite가 propose를 빠뜨려 [적용]/[생성] 버튼이 안 뜬 드문 경우에만 이 모델로 한 번 더 강제한다.
    # 이 경로만 Flash로 올려, 버튼 정확도는 회복하면서 비용 증가는 보정이 필요했던 호출로 한정한다.
    agent_force_propose_model: str = "gemini-2.5-flash"
    # tool 판단용 thinking 토큰 상한 — Lite로 낮춘 만큼 화살표 다도시 매핑·귀국일 _skip 같은
    # 결정적 판단의 안정성을 위해 약간의 추론은 허용한다. sort와 동일하게 폭주만 차단하는 낮은 값
    agent_tool_thinking_budget: int = 512
    # tool 판단 temperature — "어떤 tool을 부를지"는 결정적 작업이라 낮게 고정해 엉뚱한 tool·
    # 버튼 누락·다도시 매핑 흔들림을 줄인다 (0.7은 판단을 불안정하게 만듦)
    agent_tool_temperature: float = 0.2
    # 답변 temperature — 사용자가 읽는 문장의 톤·묘사 다양성을 위해 판단보다 높게 둔다
    agent_reply_temperature: float = 0.8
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
