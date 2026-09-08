# Redis 전면 도입 + 일정 PDF 내보내기 — 실행 계획 (2026-09-08)

조사(`redis_survey.md`) 결과와 결정 사항을 반영한 착수 계획.

## 확정된 결정

| 항목 | 결정 |
|---|---|
| Redis 범위 | 후보 1~4 전부 |
| 커밋 분할 | 4단계로 분리 |
| 로컬 환경 | 로컬도 Redis 필수 (docker compose, 분기 없음) |
| 인스턴스 | Railway Redis 플러그인 (`REDIS_URL`) |
| PDF | 특정 도구 무관, 일정 PDF 내보내기 기능 |

---

# Part 1 — Redis (4단계)

## 단계 0: 인프라 (단계 1에 포함)

- `docker-compose.yml` — `redis:7-alpine`, 포트 6379
- `server/.env` — `REDIS_URL=redis://localhost:6379`
- Railway Redis 플러그인 추가 → `REDIS_URL` 주입 (대시보드 작업, 사용자 진행)
- `ioredis` 의존성 추가
- `RedisModule` (전역) — `ConfigService`로 `REDIS_URL` 주입

`maxmemory-policy`는 **`noeviction` 기본값을 유지한다.** 인증코드가 축출되면
사용자 인증이 조용히 깨지므로, 캐시(단계 2)는 명시적 TTL로만 관리한다.

## 단계 1 — 인증코드·연동코드 (기능 버그 + 누수 해결)

`auth.service.ts`의 `verificationMap`·`linkCodeMap` 제거.

- `CodeStore` 인터페이스 도입 → `RedisCodeStore` 구현
- 키: `auth:verify:{email}`, `auth:link:{code}` / TTL 300초
- 값은 JSON 직렬화 (`verified` 플래그 포함)
- **`verified` 갱신 시 `KEEPTTL` 필수** — 재설정하면 인증 성공이 만료를 5분 연장한다
- `expiresAt` 필드는 Redis TTL로 대체돼 제거 가능하나, 테스트 영향을 보고 판단

**테스트**: `auth.service.spec.ts` 36개가 공개 메서드 경유인지 먼저 확인.
그렇다면 인메모리 `CodeStore` 구현을 주입해 대부분 그대로 유지한다.
TTL 만료 검증은 `testing-jest.md`의 가짜 타이머 규칙(`afterEach`에서 `useRealTimers`)을 따른다.

## 단계 2 — Places 캐시 3종

`place-search.service.ts`의 `Map` 3개를 Redis로.

| 캐시 | 키 | TTL |
|---|---|---|
| `cityCoordCache` | `places:geo:{city}` | **30일** (신규 — 현재 TTL 없음) |
| `resolveCache` | `places:resolve:{...}` | 24h (기존 유지) |
| `nearbyCache` | `places:nearby:{...}` | 1h (기존 유지) |

- 기존 `nearbyCacheKey()` 함수를 Redis 키 생성에 재사용
- 에러(타임아웃·429)는 캐시하지 않는 현재 동작 유지 — 재시도 가능해야 함
- `null` 결과(못 찾음)는 계속 캐시 — 반복 조회 방지 목적

**Redis 장애 시 폴백**: 캐시는 없어도 기능이 동작해야 하므로, get/set 실패를
`catch`로 삼키고 API를 직접 호출한다. **단계 1(인증)은 반대로 실패를 전파한다** —
인증이 조용히 우회되면 안 된다.

## 단계 3 — Throttler 저장소

- `@nest-lab/throttler-storage-redis` 추가
- `app.module.ts:26`의 `ThrottlerModule.forRoot`에 `storage` 지정
- 제한값(60/분, `@Throttle` 개별 설정)은 변경하지 않는다

## 단계 4 — Socket.IO Redis 어댑터

- `@socket.io/redis-adapter` + pub/sub 클라이언트 2개 (ioredis 인스턴스 별도 필요)
- `main.ts`에 커스텀 `IoAdapter` 등록
- `rules/server/websocket-chat.md`의 "브로커 없음" 서술 갱신

단계 3·4는 인스턴스 1대에서는 체감 이득이 없다. 다만 이번에 함께 넣기로 결정됐으므로,
**스케일아웃 준비**가 목적임을 커밋 메시지에 명시한다.

---

# Part 2 — 일정 PDF 내보내기

## 기존 자산

`PlanViewReadonlyClient.tsx`(403줄)가 이미 읽기 전용 일정 뷰를 렌더한다.
`GET /plan/public/:id`로 `PublicPlan`(일자별 `dayPlans` + 도시·작성자)을 받는다.
PDF에 필요한 데이터는 **이미 전부 있다** — 새 API가 필요 없다.

## 구현 방식 — 3안 비교

| 방식 | 장점 | 단점 |
|---|---|---|
| **A. 브라우저 인쇄 (`window.print` + `@media print`)** | 의존성 0, 한글 폰트 문제 없음, 서버 부하 0 | 사용자가 "PDF로 저장"을 선택해야 함, 브라우저별 여백 차이 |
| **B. 클라이언트 jsPDF + html2canvas** | 파일 직접 다운로드 | 번들 +200KB, **한글 폰트 별도 임베드 필요**, 화면 캡처라 텍스트 선택 불가·검색 불가 |
| **C. 서버 Puppeteer** | 렌더링 완전 제어, 고품질 | **Chromium ~300MB** — Railway 빌드/메모리 부담 큼, 컨테이너 비용 증가 |

### 추천: A (브라우저 인쇄)

이유:
- 지도 이미지가 아닌 **일정표(텍스트)가 본질**이다. 텍스트가 선택·검색되는 편이 낫다
- 한글 폰트를 브라우저가 처리하므로 B의 가장 큰 함정을 피한다
- C는 Places 과금까지 아끼는 이 프로젝트의 비용 감각과 맞지 않는다
- 전용 인쇄 레이아웃(`/plan/view/[planNum]/print`)을 만들면 A의 "여백 차이" 단점도 대부분 해소된다

B/C는 "다운로드 버튼 한 번에 파일이 떨어져야 한다"가 요구사항일 때만 정당화된다.
그 경우 C보다는 B + 한글 폰트(Pretendard subset) 임베드가 현실적이다.

## A안 구현 범위

1. `client/src/app/(main)/plan/view/[planNum]/print/page.tsx` — SC (rendering-strategy.md 준수)
2. `client/src/components/plans/PlanPrintView.tsx` — CC, 인쇄 전용 레이아웃
   - 지도·버튼·네비 제외, 일자별 장소 목록 중심
   - A4 세로 기준, 날짜별 페이지 분리 (`break-after: page`)
   - `DAY_COLORS`는 인쇄 시 잉크 절약을 위해 좌측 얇은 바로만 사용
3. 기존 뷰에 "PDF로 저장" 버튼 → 인쇄 페이지 새 탭 열고 `window.print()`
4. `globals.css`에 `@media print` 규칙 (헤더·푸터 숨김)

**다크모드**: 인쇄는 항상 라이트 고정 (`@media print`에서 강제) — 다크 배경이 인쇄되면
잉크 낭비이고 가독성도 나쁘다.

**권한 (확인 완료 — 서버 수정 불필요)**:

- `findOnePublic`(`plan.service.ts:100`)은 `isPublic`이 아니면 `ForbiddenException`
- `findOne`(`plan.service.ts:116`, JWT)은 **소유자면 비공개도 허용**

즉 두 경로가 이미 존재한다. 인쇄 페이지는 기존 뷰와 동일하게
**로그인 상태면 `GET /plan/:id`, 아니면 `GET /plan/public/:id`** 를 쓰면 된다.
`PlanViewReadonlyClient`가 이미 이 분기를 갖고 있는지 확인하고 재사용한다.

**서버 로직을 건드리지 않으므로 PDF 작업은 순수 프론트엔드 범위다.**

## 테스트

`common/testing.md` 기준 **UI·스타일은 테스트 불필요**. 권한 확인 결과 서버 로직
변경이 없으므로(기존 엔드포인트 재사용), PDF 작업에는 테스트를 작성하지 않는다.
이 판단 근거를 작업 완료 시 사용자에게 한 줄로 보고한다(`harness.md`).

---

# 실행 순서

```
1. Redis 단계 0+1  (인프라 + 인증코드)     ← 기능 버그
2. Redis 단계 2    (Places 캐시)           ← 과금 절감
3. Redis 단계 3    (Throttler)
4. Redis 단계 4    (Socket.IO 어댑터)
5. PDF 내보내기                             ← 독립적, 순서 무관
```

PDF는 Redis와 완전히 독립적이라 먼저 해도 무방하다.
다만 Redis 단계 1이 **실사용자에게 영향 있는 버그 수정**이므로 우선순위가 높다.

## 사용자 작업 (제가 못 하는 것)

- Railway 대시보드에서 Redis 플러그인 추가 → `REDIS_URL` 확인
- 로컬에 Docker 설치 (없다면)

## 문서 갱신 (각 단계 완료 시)

- `rules/common/railway.md` — `REDIS_URL` 환경변수 추가
- `rules/server/websocket-chat.md` — "브로커 없음" → Redis 어댑터 (단계 4)
- `CLAUDE.md` — 아키텍처에 Redis 추가
