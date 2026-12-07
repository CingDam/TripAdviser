# Python (ai-server) 규칙

ai-server는 FastAPI + LangChain + Gemini 구조다.

## 코드 스타일

- **타입 힌트 필수** — 함수 인자와 반환값에 모두 명시
  ```python
  # X
  def sort_places(places, date):

  # O
  def sort_places(places: list[Place], date: str) -> list[Place]:
  ```
- **Pydantic 모델** — 요청/응답 스키마는 `core/models.py`에 정의. 딕셔너리를 직접 반환하지 않음
- **비즈니스 로직** — `services/`에만 작성. `routers/`는 요청 수신·응답 반환만 담당

## 구조 규칙

```
routers/   HTTP 엔드포인트만 (DI, 검증)
services/  핵심 로직 (분류, 정렬 알고리즘)
core/      공용 모델·프롬프트·설정
```

새 기능 추가 시 이 구조를 유지한다. 라우터에 로직을 직접 작성하지 않는다.

파일 하나는 500줄(빈 줄·주석 제외) 상한 — 기준은 `common/typescript.md`의 "파일 크기"와 같다. 린터가 없어 code-reviewer가 확인한다.

## 환경 변수

- `.env` 파일은 절대 커밋하지 않는다 (`.gitignore` 필수)
- 환경변수는 `config.py`의 Pydantic `Settings`를 통해서만 접근
  ```python
  from config import settings
  api_key = settings.gemini_api_key  # os.environ 직접 접근 금지
  ```

## Gemini 호출 안정성

모델 이름은 `config.py`에만 둔다(`llm_light_model`·`agent_*_model`) — 서비스 파일에 직접 쓰지 않는다.
정렬·분류처럼 제약이 많은 작업에서 추론(thinking)이 폭주하면 응답이 느려져 타임아웃된다.

```python
# X — 추론 무제한 → 장소 10개+ 정렬 시 35초 초과로 DeadlineExceeded (2.5 Flash 시절 실제 장애)
ChatGoogleGenerativeAI(model=settings.llm_light_model, request_timeout=35, max_retries=0)

# O — 결정적 작업은 추론 깊이를 낮게 고정. Gemini 3은 thinking_level, 2.5는 thinking_budget(512)
# 끄기(minimal·0)는 동선 품질 저하 우려 → low로 폭주만 차단
ChatGoogleGenerativeAI(
    model=settings.llm_light_model,
    request_timeout=45,
    max_retries=0,        # 지수 백오프로 2분+ 블로킹 방지 — 즉시 실패 후 클라이언트 재시도
    thinking_level=settings.sort_thinking_level,
)
```

Gemini 3 모델은 `temperature`를 받지 않는다(고정 샘플링, 넘기면 경고만 남고 무시) — 넘기지 않는다.

### tool 호출 대화는 thought_signature가 필요하다 — langchain-google-genai 4.5.4 이상 유지

Gemini 3 계열은 대화 기록의 functionCall에 서명이 없으면 400으로 거부한다
(`Function call is missing a thought_signature`). **2026-12-01부터 Google이 `gemini-2.5-pro`·`gemini-2.5-flash`를
Gemini 3.x로 대신 처리**해서 2.5 모델 이름으로 불러도 같은 검사에 걸린다(`flash-lite`는 대상 아님).
챗봇은 tool 판단(flash-lite, 서명 없음)의 functionCall을 답변 모델(당시 2.5-pro)에 넘기므로 매 턴 실패했다(2026-12-03 운영).

- 2.x는 서명을 버리고, 4.0.0은 Gemini 3 이름에만 대비한다. **4.5.4**부터 대신 처리되는 2.5 모델에도 서명 없는 호출에
  검사 건너뛰기 값(`skip_thought_signature_validator`)을 채운다 — `requirements.txt`를 이보다 내리지 않는다
- `tests/test_gemini_signature.py`가 답변·보정 모델에 이 값이 들어가는지 고정한다. 모델을 바꾸면 이 테스트부터 돌린다

4.x는 서명이 붙거나 Gemini 3이면 `content`를 **블록 목록**으로 준다 — 응답 글자는 `.text`로 읽는다.

```python
# X — content가 list면 json 파싱·스트리밍이 깨진다
raw = response.content
# O — 글자 블록만 이어 붙인 문자열 (thinking 블록 제외)
raw = response.text          # 스트리밍도 chunk.text
```

## 챗봇 tool 추가

- tool 모듈 하나가 `TOOL = ToolSpec(schema, execute, label, summarize)`를 export하고 `services/tools/__init__.py`의 `TOOLS`에 한 줄 추가한다 — agent_service는 고치지 않는다
- 화면에 이미 있는 기능(정렬 등)을 챗봇에서 부르게 할 때는 tool을 새로 만들지 않는다 — `propose_app_action`의 `APP_ACTIONS`에 한 줄, client `ai-chat/appActions.ts`에 한 항목. tool이 늘수록 tool 판단 모델이 헷갈린다
- 버튼이 되는 tool 결과는 `proposal_type`을 단다 — agent_service가 이 값으로 제안을 모은다(tool 이름 목록 없음)
- tool 인자에 키가 정해지지 않은 객체(`additionalProperties`, 예: `{날짜: 도시}`)를 쓰지 않는다 — Gemini 3 tool 판단 모델이 비우거나 `{"FF": "value"}`로 망가뜨려 다도시 생성이 조용히 한 도시가 됐다(2026-12-04 평가). `[{date, city}]`처럼 고정 필드 목록으로 받고, 실행 쪽에서 형식을 다시 검사한다
- 추가·교체 제안은 `tools/proposal_check`로 일정과 맞는지 검사한다(없는 날짜, 이미 담긴 장소, 그 날에 없는 장소 삭제) — 어긋나면 버튼 대신 `{"error", "hint"}`를 돌려 모델이 다음 단계에서 고친다. `error`는 화면(생각 과정)에 그대로 보이므로 사용자가 읽을 문장으로, 모델용 설명은 `hint`에. 겹침 판정은 정확 일치만(부분 일치는 멀쩡한 추천을 막는다)이고 사용자가 재방문·옮기기를 직접 말한 경우는 `allow_existing`으로 건너뛴다. 삭제 대상 찾기는 지울 이름이 장소 이름 안에 든 경우까지만(약칭 허용, client `ActionCard`와 같은 기준) — 반대 방향은 일정에 없는 "이치란 라멘 도톤보리점"을 지우다 관광지 "도톤보리"를 지웠다
- `summarize`는 정상 결과만 다룬다(`"error"` 키는 agent_service가 공통 처리). 문구를 바꾸면 `tests/test_tool_registry.py`도 함께 갱신
- 흐름 규칙(`tests/test_agent_flow.py`가 고정): 시스템 지시는 모든 요청에서 같게(대화 요약은 사용자 컨텍스트에 — 앞부분 캐시), 답변 모델에는 tool 왕복 대신 `_to_reply_messages`의 결과 텍스트만(tool 정의 없음), 후속 질문은 답변 스트리밍과 동시에

## 챗봇 맥락 필드는 거부하지 말고 자른다

대화 기록·일정처럼 **참고용으로 같이 오는 값**이 상한을 넘으면, 422로 거부하지 말고 `field_validator(mode='before')`로 앞쪽만 받는다.
거부하면 그 상태에서는 챗봇에 아무것도 물을 수 없다 — 2026-12-03에 긴 답변(`ChatHistory.text`), 같은 날 장소가 많은 날(`ChatDayPlan.places`)로 두 번 났다.
상한 자체는 그대로 둔다(인젝션 방어). 사용자가 직접 쓴 `message`처럼 잘리면 뜻이 바뀌는 값은 클라이언트에서 막는다.

```python
# X — '알차게' 생성(10곳 + 하차역)으로 21곳이 되면 챗봇 요청 전체가 422
places: list[str | ChatPlaceBrief] = Field(max_length=20)

# O — 상한은 두고, 넘치면 앞쪽만
@field_validator('places', mode='before')
@classmethod
def clip_places(cls, v: object) -> object:
    return v[:CHAT_DAY_PLACES_MAX] if isinstance(v, list) else v
```

## Nest 호출·관측

- ai-server → Nest 호출은 항상 `config.nest_headers()` 헤더를 쓴다 (내부 인증 + 전역 rate limit 제외)
- 챗봇 턴 기록은 `services/agent_trace.AgentTrace` — 새 LLM 인스턴스에는 `callbacks=[trace.usage]`, 새 실패 분기에는 `trace.flag(...)`를 추가한다. 기록 실패가 응답을 막으면 안 되므로 전송은 fire-and-forget
- 이동수단은 `transit_service.infer_transit_modes`(실제 데이터 우선, 못 정한 구간만 AI). 정렬 후 순서 보정은 `route_refine` — AI가 정한 시간대·교통 거점 위치는 바꾸지 않는다
- 정렬 시간대 ↔ 영업시간은 `hours_check`가 코드로 검사하고, 위반이 있을 때만 사유를 붙여 한 번 재정렬한다 — 수선은 원본보다 나을 때만 쓰고 실패해도 원본 유지
- 챗봇 tool 미리 실행(`agent_prefetch`)은 조회용(`get_weather`·`search_places`)만, 인자가 예측과 같을 때만 결과를 쓴다. 상태를 바꾸는 tool은 넣지 않는다

## 주석

- 한국어로 작성 (클라이언트 코드베이스 통일)
- 알고리즘 로직(분류 기준, 거리 계산 방식)에는 반드시 주석 명시

## 테스트

`testing-pytest.md` 참조 (판단 기준은 `common/testing.md`).
