# 증상 색인 — 막혔을 때 먼저 찾는 곳

rules는 자동으로 읽히지 않는다(`harness.md`). 작업을 시작할 때 읽은 규칙만으로는 중간에 막힌 순간을 못 잡는다 —
2026-12-03 챗봇 400을 고칠 때 이미 적힌 규칙을 다시 찾지 않아 추정이 한 번 빗나갔다.
작업 중에 필요한 요령을 그때그때 다시 찾게 하는 색인이다(Skill-Venus식 "필요할 때 검색", 학습 모델 없이 grep으로).

**언제 연다**: 같은 오류를 두 번째 만났을 때, 원인을 모르는 오류·로그를 받았을 때, 배포 후 장애 로그를 받았을 때.
**찾는 법**: 오류 문자열·로그의 핵심 단어로 이 파일을 grep → 볼 곳의 절을 Read. 없으면 원인을 찾은 뒤 `gc.md` 기준으로 행을 추가한다.

## ai-server (FastAPI · Gemini)

| 증상(검색어) | 원인 | 볼 곳 |
|---|---|---|
| `Function call is missing a thought_signature` · 챗봇 tool 호출 다음 400 | Google이 2.5 모델을 Gemini 3.x로 대신 처리 + 래퍼가 서명을 못 채움 | `ai-server/python.md` 서명 절 |
| 챗봇 다도시 생성이 한 도시로 · tool 인자가 `{}`·`{"FF": "value"}` | Gemini 3 tool 판단 모델이 키 자유 객체(`additionalProperties`)를 망가뜨림 | `ai-server/python.md` 챗봇 tool 추가 |
| `일정 생성 응답 변환 실패` · 자동생성만 502 | LLM 후보 값(빈 이름·null 글자 등)이 응답 모델에 걸림 — 로그 `fields:`가 걸린 칸. 장소가 13곳 넘게 남으면 고르기를 건너뛴 날(도착·출국일·도시 이동일) | `services/chat_service.generate`·`day_selector.apply_to_days` |
| `DeadlineExceeded` · 정렬 35초 초과 | 추론(thinking) 폭주 | `ai-server/python.md` Gemini 호출 안정성 |
| `uses fixed sampling defaults` · `temperature will be ignored` | Gemini 3은 고정 샘플링이라 temperature를 받지 않음 | `ai-server/python.md` Gemini 호출 안정성 |
| JSON 파싱 실패 · 스트리밍 글자에 `[{'type': 'text'` | 4.x 래퍼는 `content`가 블록 목록 | `ai-server/python.md` 서명 절 |
| `ConnectError` (턴 기록·근처 역·도보시간) | 운영 `NEST_URL` 없음 → localhost로 감 | `common/railway.md` fastApi 환경변수 |
| `UnsupportedProtocol` (같은 곳) | `NEST_URL`에 `http://` 빠짐·따옴표 포함 | `common/railway.md` fastApi 환경변수 |
| `영업시간 조회 실패 — 검사 생략` · 영업시간 경고가 안 뜸 | Nest 영업시간 엔드포인트 실패(키·429) 또는 `NEST_URL` 문제 | `common/railway.md` 영업시간 |
| 턴 기록 flag `prefetch_miss`가 많음 | 미리 실행 예측(키워드→tool)이 넓음 — 헛짚은 장소 검색은 과금 | `ai-server/python.md` Nest 호출·관측 |
| 정렬 로그 `AI폴백` 숫자가 큼 · 하차역·이동수단이 엉뚱함 | Nest 조회 실패로 AI 추정 대체 — 위 두 줄 확인 | `common/railway.md` fastApi 환경변수 |
| HTTP 로그 `422` (예: `POST /api/chat/stream 422 1ms`) | 요청 모델(`core/models.py`) 검증 실패 — 바로 위 `요청 검증 실패 — 필드:규칙` 줄이 걸린 필드다 | 그 필드의 `Field` 상한과 클라이언트가 보내는 값 비교 · 챗봇 맥락 값이면 `ai-server/python.md` 맥락 필드 절 |
| `RuntimeError: 테스트에서 외부 네트워크 호출 발생` | 모킹 누락(네트워크 문제 아님) | `ai-server/testing-pytest.md` |
| 모킹했는데 실제 Gemini가 호출됨 | `__or__`를 인스턴스에 패치함 | `ai-server/testing-pytest.md` |
| 테스트 collection에서 `ValidationError` (`gemini_api_key`) | CI에 `.env`가 없어 `Settings()`가 import 시점에 실패 | `ai-server/testing-pytest.md` 테스트 부트스트랩 |

## server (NestJS · TypeORM · Redis)

| 증상(검색어) | 원인 | 볼 곳 |
|---|---|---|
| `DataTypeNotSupportedError` (서버 시작 시) | nullable 컬럼에 `type` 누락 | `server/nestjs.md` TypeORM Entity |
| `ER_BAD_FIELD_ERROR` · `Unknown column` (배포 후) | `synchronize: false` — 마이그레이션 SQL 미실행 | `server/nestjs.md` synchronize |
| `reading 'databaseName'` | `orderBy`에 snake_case 또는 `addSelect` 별칭 | `server/nestjs.md` orderBy 두 절 |
| `alias was not found` · 특정 정렬에서만 500 | 조인 + take + 서브쿼리 정렬을 한 쿼리에 | `server/nestjs.md` 조인+페이지 |
| ai 생성만 502 · 30초에 끊김 | 프록시 HttpModule 타임아웃 < ai-server 상한 | `server/nestjs.md` 프록시 타임아웃 |
| `TS2322` (`where`에 null) | `where`에 `null`을 직접 씀 | `server/nestjs.md` |
| 인증 만료가 계속 연장됨 | Redis 값 갱신 때 TTL을 다시 줌 | `server/nestjs.md` Redis |
| 재배포마다 인증 메일 무효 | 인증코드를 프로세스 메모리에 둠 | `common/railway.md` Redis |
| 모든 사용자가 429 · rate limit 한 버킷 | `trust proxy` 누락으로 `req.ip`가 프록시 IP | `common/security.md` 프록시 뒤 실제 IP |
| `Connection is closed` (종료 시) | Socket.IO보다 pub/sub을 먼저 끊음 | `server/websocket-chat.md` Redis 어댑터 |
| `Reflect.getMetadata is not a function` | DTO 단독 테스트에 `reflect-metadata` 미임포트 | `server/testing-jest.md` DTO 테스트 |
| `undefined is not a function` (테스트) | mock이 서비스 메서드를 다 안 채움 | `server/testing-jest.md` |
| 남의 일정이 지워진 뒤 403 | 트랜잭션에서 권한 검사가 삭제보다 늦음 | `server/testing-jest.md` 트랜잭션 |
| 배포 헬스체크 계속 실패 | 배포 헬스체크가 DB·Redis까지 봄 | `common/railway.md` 헬스체크 |
| 자동생성 resolve 전멸 · Places 400 | `locationBias` 반경 50km 초과 | `common/railway.md` Places 반경 |
| 도시 사진이 엉뚱함 | Pexels를 한글 검색어로 찾음 | `common/railway.md` Pexels |

## client (Next.js · React)

| 증상(검색어) | 원인 | 볼 곳 |
|---|---|---|
| 다른 날 장소가 현재 탭 위에 남음 | 같은 id가 여러 날에 있어 dnd-kit 노드가 재사용됨 | `frontend/react-nextjs.md` |
| 한글 Enter로 두 번 전송 | `isComposing` 가드 누락 | `frontend/react-nextjs.md` |
| 모바일에서 하단 탭바가 밀림 | `h-screen`(100vh)이 주소창까지 포함 | `frontend/react-nextjs.md` 모바일 레이아웃 |
| 모바일 드래그가 끊김 | `PointerSensor`만 사용 — 브라우저가 터치를 스크롤로 가져감 | `frontend/react-nextjs.md` 모바일 레이아웃 |
| 모달이 패널 폭으로 잘림 | 패널(`overflow-hidden`) 안에 `absolute inset-0`으로 그림 | `frontend/react-nextjs.md` 모바일 레이아웃 |
| 외부 이미지 500 | `next/image` `remotePatterns`에 도메인 없음 | `common/security.md` remotePatterns |
| 입력창·AI 답변 글자 일부가 다른 글꼴(맑은 고딕 등)로 보임 | 글자 범위별 조각 글꼴을 쓰면 새 글자마다 조각을 받는 동안 기본 글꼴 | `frontend/ui-ux.md` 타이포그래피 |
| 글꼴이 Arial로 보임 | `body` 등에 `font-family` 직접 지정 | `frontend/ui-ux.md` 타이포그래피 |
| 테두리가 글자색으로 보임 | Tailwind v4는 색 없는 `border`가 글자색 | `frontend/ui-ux.md` 화면 구성 |
| iOS에서 입력이 안 됨 | `user-select: none` 입력창 예외 규칙을 지움 | `frontend/ui-ux.md` 접근성 |

## 도구 · 배포

| 증상(검색어) | 원인 | 볼 곳 |
|---|---|---|
| 커밋 제목이 `@` | PowerShell here-string 구분자가 메시지에 섞임 | `common/git-workflow.md` |
| 로컬 lint는 통과, CI lint 실패 | server lint 스크립트의 `--fix` | `common/verify.md` 린트/빌드 |
| `NEXT_PUBLIC_*` 바꿨는데 반영 안 됨 | 빌드 시점에 번들에 들어감 | `common/railway.md` 주의사항 |
