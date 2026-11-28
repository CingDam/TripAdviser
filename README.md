# Planit ✈️

[![CI](https://github.com/CingDam/TripAdviser/actions/workflows/ci.yml/badge.svg)](https://github.com/CingDam/TripAdviser/actions/workflows/ci.yml)

> AI 기반 여행 일정 계획 서비스 — 도시를 고르고, 지도에서 장소를 담고, AI 플래너와 대화하며 동선을 완성한다.

여행 블로거 출신 컨셉의 **Planit AI**가 장소를 추천하고, 전체 일정을 자동 생성하며, 날짜별 동선을 최적화한다. 사용자는 3패널 에디터에서 검색 → 담기 → 정렬 → 저장까지 한 화면에서 끝낼 수 있다.

---

## 주요 기능

| 영역 | 기능 |
|---|---|
| **AI 플래너 (챗봇)** | 장소 추천 · 일정 분석 · 예산 추정 · 날씨 조회 · 두 장소 비교 — SSE 스트리밍 + tool 호출 기반 Agent |
| **일정 자동생성** | "3박4일 오사카-교토" 같은 요청으로 날짜별 일정 전체 생성, 꼭 가고 싶은 장소(`must_visit`) 강제 포함 |
| **동선 정렬** | 날짜별 담은 장소를 Gemini가 이동 효율 기준으로 재정렬, 중간 교통 거점(역) 자동 삽입 |
| **3패널 에디터** | `검색(좌) · 일정(중) · 지도(우)` 구조, 드래그 앤 드롭 순서 변경(모바일은 카드 길게 눌러 드래그), 일자별 색상 구분 |
| **반응형** | 1024px 이상은 3패널, 그 미만(모바일·태블릿·폴더블 펼침)은 하단 탭바(AI·검색·일정·지도)로 전환 |
| **지도 연동** | Google Maps 위에 장소·마커·동선 표시, Places 검색(장소명 직접 매칭 우선 + 주변 카테고리, 검색어 유지한 채 카테고리 전환) |
| **커뮤니티** | 게시글 · 댓글/대댓글 · 좋아요 · 이미지 첨부 · 일정 공유 |
| **리뷰** | 장소 리뷰 작성 · 평점 · 좋아요 · 이미지 |
| **실시간 채팅** | 도시별/1:1 채팅방, WebSocket(Socket.IO) + MongoDB 메시지 저장 |
| **인증** | 이메일 회원가입(인증코드) · JWT · Google/Kakao/Naver 소셜 로그인 |

---

## 아키텍처

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   client        │     │   server        │     │   ai-server     │
│   Next.js 15    │────▶│   NestJS        │────▶│   FastAPI       │
│   :3000         │     │   :3001         │     │   :8000         │
│                 │     │                 │     │   Gemini 2.5    │
└─────────────────┘     └────────┬────────┘     └─────────────────┘
                                 │
                        ┌────────┴────────┐
                        │  MySQL  │ MongoDB │
                        │ (메타)  │ (채팅)  │
                        └─────────┴─────────┘
```

- **client** — Next.js 15 App Router. 서버 컴포넌트 우선, 인터랙션은 하위 클라이언트 컴포넌트로 분리. 상태는 Zustand 단일 스토어(`usePlanStore`)
- **server** — NestJS 레이어드 아키텍처(Controller/Service/Entity). 메타데이터는 MySQL(TypeORM), 채팅 메시지는 MongoDB(Mongoose). AI 서버 호출은 `ai-proxy`가 `X-Internal-Secret`으로 중계
- **ai-server** — FastAPI + LangChain + Gemini 2.5. tool 호출은 빠른 **Flash**, 사용자가 읽는 최종 답변만 **Pro**를 쓰는 하이브리드 구조

> 클라이언트는 AI 서버를 직접 호출하지 않는다. NestJS `ai-proxy`만이 내부 시크릿으로 ai-server에 접근한다.

---

## 기술 스택

**Client** — Next.js 15 · React 19 · TypeScript · Tailwind CSS v4 · Zustand · TanStack Query · @vis.gl/react-google-maps · dnd-kit · Socket.IO Client

**Server** — NestJS 11 · TypeORM(MySQL) · Mongoose(MongoDB) · Passport(JWT·Google·Kakao·Naver) · Socket.IO · Throttler

**AI Server** — FastAPI · LangChain · langchain-google-genai(Gemini 2.5 Flash·Pro) · slowapi(rate limit)

**Infra** — Railway(3개 서비스 분리 배포) · Cloudflare R2/S3(이미지) · Open-Meteo(날씨) · Google Maps/Places/Routes API

---

## 시작하기

### 사전 요구사항

- Node.js ≥ 20
- Python ≥ 3.11
- MySQL · MongoDB
- API Key: Gemini · Google Maps

### 1. 클라이언트

```bash
cd client
npm install
npm run dev          # http://localhost:3000
```

### 2. NestJS 서버

```bash
cd server
npm install
npm run start:dev    # http://localhost:3001
```

### 3. AI 서버

```bash
cd ai-server
pip install -r requirements.txt
uvicorn main:app --reload --port 8000   # http://localhost:8000
```

---

## 환경 변수

각 서비스 디렉터리에 `.env` 파일을 둔다. (커밋 금지 — `.gitignore`에 포함)

### client/.env

```env
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=<API Key>
NEXT_PUBLIC_GOOGLE_MAPS_ID=<Map ID>
NEXT_PUBLIC_NEST_URL=http://localhost:3001
NEXT_PUBLIC_FASTAPI_URL=http://localhost:8000
EXCHANGE_API_KEY=<환율 API Key>
```

### server/.env

```env
PORT=3001
DB_HOST=localhost
DB_PORT=3306
DB_USER=<user>
DB_PASSWORD=<password>
DB_NAME=tripit
MONGODB_URI=mongodb+srv://<user>:<pw>@<host>/<db>
JWT_SECRET=<강력한 랜덤 키>
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:3000
INTERNAL_SECRET=<ai-server 호출 인증 시크릿>
# 메일·소셜·R2 등 추가 변수는 .claude/rules/common/railway.md 참조
```

### ai-server/.env

```env
GEMINI_API_KEY=<Gemini API Key>
GOOGLE_MAPS_API_KEY=<Google Maps API Key>
INTERNAL_SECRET=<server와 동일한 시크릿>
NEST_URL=http://localhost:3001
CLIENT_URL=http://localhost:3000
```

> `NEXT_PUBLIC_` 접두사 변수는 빌드 시 번들에 포함된다 — 외부 노출돼도 되는 값에만 사용한다.

---

## 디렉터리 구조

```
.
├── client/                  Next.js 15 (App Router)
│   └── src/
│       ├── app/             라우트 (SC만) — (main) · (plan) 그룹
│       ├── components/      도메인별 클라이언트 컴포넌트
│       ├── store/           usePlanStore (Zustand)
│       ├── constants/       dayColors · placeTypes
│       └── config/          api.config.ts
├── server/                  NestJS
│   └── src/
│       ├── auth/            JWT · 소셜 로그인 · 이메일 인증
│       ├── plan/            여행 일정 CRUD
│       ├── community/       게시글 · 댓글 · 좋아요
│       ├── review/          장소 리뷰
│       ├── chat/            WebSocket 채팅 (MySQL 메타 + MongoDB 메시지)
│       ├── place-search/    Google Places 검색 중계
│       ├── ai-proxy/        ai-server 내부 호출 게이트웨이
│       └── city · user · notification · common
├── ai-server/               FastAPI + Gemini
│   ├── routers/             sort · chat (HTTP 엔드포인트)
│   ├── services/
│   │   ├── agent_service    tool 호출 Agent loop (SSE)
│   │   ├── chat_service     채팅 · 자동생성 · 교통거점 선택
│   │   ├── sort_service     동선 정렬
│   │   └── tools/           search_places · propose_* · evaluate_* 등 10개 tool
│   └── core/                models · prompts · city_coords
└── document/                DB 스키마(SQL) · ERD · 학습 가이드
```

---

## API 개요

NestJS 서버는 `/api` 프리픽스를 사용한다.

| 컨트롤러 | 경로 | 역할 |
|---|---|---|
| auth | `/api/auth` | 회원가입 · 로그인 · 소셜 · 이메일 인증 |
| user | `/api/user` | 회원 정보 |
| plan | `/api/plan` | 여행 일정 CRUD |
| city | `/api/city` | 도시 목록 · 상세 |
| community | `/api/community` | 게시글 · 댓글 · 좋아요 |
| review | `/api/review` | 리뷰 · 좋아요 |
| place-search | `/api/place-search` | Google Places 검색·근처 |
| chat/rooms | `/api/chat/rooms` | 채팅방 메타 (메시지는 WebSocket) |
| ai | `/api/ai` | ai-server 중계 (채팅·정렬·자동생성) |

FastAPI(ai-server) 엔드포인트: `/api/chat` · `/api/chat/stream`(SSE) · `/api/generate` · `/api/sort` · `/api/select-transit`

**Rate limit** — Nest(`@nestjs/throttler`, Redis 저장소)가 사용자 IP 기준으로 1차 제한한다. Railway 프록시 뒤에서 실제 IP를 얻기 위해 `trust proxy`를 켠다. ai-server는 Nest가 넘기는 `X-Client-IP`(내부 시크릿 검증 후에만 신뢰)를 키로 2차 제한한다.

WebSocket 게이트웨이는 REST와 별도다 — 채팅 메시지(`chat.gateway`), 알림(`notification.gateway`)은 Socket.IO 이벤트로 주고받는다.

---

## 테스트 · CI

```bash
cd server && npm test                  # Jest 147개 — 서비스·DTO 단위 테스트
cd ai-server && python -m pytest tests/ -q   # pytest 32개 — 파싱·가드레일
```

DB나 외부 API를 띄우지 않는다. Repository는 모킹으로 주입하고, LLM 응답은 고정값으로 대체한다.
Gemini 응답은 비결정적이라 정렬 품질 자체는 검증 대상이 아니며, **AI가 잘못된 응답을 줬을 때
사용자 입력이 유실되지 않는지**(없는 장소 생성·중복·누락·잘못된 시간대 거부)를 검증한다.

`tests/conftest.py`가 외부 네트워크 연결을 차단해, 모킹이 누락되면 조용히 실제 API로
나가지 않고 즉시 실패한다.

인증(`auth.service` 95.8%)·트랜잭션 쓰기(`plan.service` 83.6%)처럼 깨졌을 때
피해가 큰 레이어를 우선 덮는다. 단순 조회·위임에는 하한을 두지 않는다.
작성 기준은 [.claude/rules/common/testing.md](.claude/rules/common/testing.md) 참조.

GitHub Actions는 push·PR마다 lint → build → test를 돌린다.
모노레포이므로 [paths-filter](.github/workflows/ci.yml)로 **변경된 서비스의 job만** 실행한다.

---

## 배포

Railway에 **3개 서비스**로 분리 배포한다. 각 서비스의 Root Directory를 `client` / `server` / `ai-server`로 지정한다. 자세한 환경 변수·빌드 설정은 [.claude/rules/common/railway.md](.claude/rules/common/railway.md) 참조.

---

## 데이터베이스

스키마는 [document/foward_engineering_sql.sql](document/foward_engineering_sql.sql)에 정의돼 있다. 주요 테이블: `tb_user` · `tb_plan` · `tb_day_plan` · `tb_city` · `tb_community` · `tb_review` · `tb_chat_room`. 전체 명세는 [.claude/rules/server/database.md](.claude/rules/server/database.md) 참조.
