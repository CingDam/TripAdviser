# Redis 도입 조사 (2026-09-08)

코드를 수정하지 않고 조사만 수행했다. 결론: **도입할 값이 있다.**
단, 4개 후보의 시급성이 크게 다르므로 한 번에 넣지 않는다.

---

## 왜 지금 문제가 되는가 — Railway 재시작

`server/railway.json`은 `restartPolicyType: "ON_FAILURE"` (최대 3회 재시도)다.
여기에 배포마다 컨테이너가 새로 뜬다. 즉 **프로세스 메모리는 수시로 초기화된다.**

현재 서버는 인증코드·연동코드·API 캐시를 전부 프로세스 메모리(`Map`)에 들고 있어,
재시작 때마다 이 상태가 통째로 사라진다. 아래 후보는 모두 이 한 가지 원인에서 나온다.

---

## 후보 1 — 이메일 인증코드 / 소셜 연동 코드 (시급도: 상)

`server/src/auth/auth.service.ts:53,56`

```ts
// 인증코드 임시 저장소 — 서버 재시작 시 초기화됨 (프로덕션에서는 Redis로 교체)
private readonly verificationMap = new Map<string, VerificationEntry>();
private readonly linkCodeMap = new Map<string, LinkCodeEntry>();
```

주석이 이미 문제를 인지하고 있다. TTL은 양쪽 다 5분(`CODE_TTL_MS`, `LINK_CODE_TTL_MS`).

### 문제 1 — 기능 버그: 재시작 시 진행 중인 인증이 무효화된다

사용자가 인증 메일을 받고 코드를 입력하기까지의 5분 사이에 배포·크래시가 일어나면
`verificationMap`이 비어 `"인증코드를 먼저 요청해 주세요"`가 뜬다. 사용자는 방금 받은
메일을 들고 있는데 서버는 모른다고 답한다. 소셜 연동(`linkCodeMap`)도 동일하다.

배포가 잦을수록 회원가입 이탈로 직결된다.

### 문제 2 — 느린 메모리 누수

만료 엔트리 삭제는 있으나 **재방문 시에만(lazy) 동작**한다.

| 경로 | 삭제 시점 |
|---|---|
| `verifyCode` (L85) | 만료된 코드로 **다시 시도할 때만** |
| `register` (L119) | 가입을 **완료했을 때만** |
| `isValidLinkCode` / `linkSocial` (L233,246) | 해당 코드로 **다시 접근할 때만** |

주기적 스윕(`setInterval`)이 없다. 따라서 **인증만 받고 돌아오지 않은 이메일의 엔트리는
영구히 남는다.** 이탈률을 감안하면 이쪽이 다수다. 재시작이 우연히 청소해 주고 있을 뿐이라,
서버가 안정적으로 오래 뜰수록 오히려 누수가 쌓이는 역설적 구조다.

### Redis 적용 시

`SET key val EX 300` 하나로 두 문제가 동시에 사라진다. TTL 만료는 Redis가 처리하므로
스윕 로직 자체가 불필요하고, 상태가 프로세스 밖에 있어 재시작과 무관해진다.

`verified` 플래그 갱신(L92)이 있으므로 값은 JSON 직렬화로 저장하고
갱신 시 **남은 TTL을 유지**해야 한다 (`SET ... KEEPTTL`). 그냥 `EX 300`을 다시 주면
인증 성공이 만료를 5분 연장해 버린다.

---

## 후보 2 — Places API 캐시 3종 (시급도: 중상)

`server/src/place-search/place-search.service.ts:119,125,131`

| 캐시 | TTL | 상한 | 문제 |
|---|---|---|---|
| `cityCoordCache` | **없음** | **없음** | 무제한 증가. 엔트리에 `at` 타임스탬프조차 없다 |
| `resolveCache` | 24h (`RESOLVE_TTL_MS`) | 없음 | 재시작 시 소실 |
| `nearbyCache` | 1h (`NEARBY_TTL_MS`) | 없음 | 재시작 시 소실 |

### 문제 1 — `cityCoordCache`는 무제한 증가한다

`geocodeCity`(L143)는 `has`로 확인 후 그대로 반환할 뿐, 만료 개념이 없다.
도시명은 **사용자 자유 입력**이므로 키 공간이 사실상 무한하다. 오타·장난 입력까지
전부 영구 적재된다(실패한 조회도 `null`로 캐시됨 — L159).

세 캐시 모두 LRU 상한이 없어, 트래픽이 늘면 컨테이너 메모리 한계까지 자란다.

### 문제 2 — 재시작이 과금 절감을 리셋한다

`.claude/rules/common/railway.md`는 Places FieldMask를 Basic 티어로 제한하고
Routes API 호출 구간을 좁히는 등 과금에 상당히 신경 쓰고 있다. 그런데 캐시가
프로세스 메모리에 있어 **배포할 때마다 그 절감이 0에서 다시 시작한다.**
resolve 캐시 TTL이 24시간인데 하루에 한 번만 배포해도 캐시 히트가 거의 없다는 뜻이다.

### Redis 적용 시

TTL·LRU 축출(`maxmemory-policy allkeys-lru`)을 Redis에 위임하면 상한 문제와
소실 문제가 함께 해결된다. `cityCoordCache`에는 TTL을 새로 정해야 한다
(도시 좌표는 거의 불변이므로 길게 — 30일 정도).

---

## 후보 3 — Throttler 저장소 (시급도: 하, 스케일아웃 시 상)

`server/src/app.module.ts:26` — `ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])`

저장소를 지정하지 않아 기본 인메모리다. **인스턴스가 1대인 지금은 정상 동작한다.**
2대로 늘리는 순간 카운터가 분산돼 실효 rate limit이 인스턴스 수만큼 뚫린다.
`.claude/rules/common/security.md`가 브루트포스 방지를 위해 건 제한이 무력해진다.

교체는 `@nest-lab/throttler-storage-redis` 한 줄이라, **스케일아웃을 실제로 할 때**
하면 된다. 지금 하면 체감 이득이 없다.

---

## 후보 4 — Socket.IO 어댑터 (시급도: 하, 스케일아웃 시 필수)

`.claude/rules/server/websocket-chat.md`에 이미 명시돼 있다:
"브로커 없음 (서버 1대 기준 — 스케일아웃 시 Redis 추가)".

인스턴스가 2대가 되면 A인스턴스에 붙은 사용자와 B인스턴스에 붙은 사용자가
같은 방에서 서로의 메시지를 못 받는다. `@socket.io/redis-adapter`로 해결한다.
후보 3과 같은 시점에 함께 처리하면 된다.

---

## 권장 순서

```
1. 인증코드·연동코드   ← 지금. 기능 버그 + 누수를 동시에 고침
2. Places 캐시         ← 그 다음. 실제 과금 절감
3. Throttler + Socket.IO 어댑터  ← 인스턴스를 2대로 늘릴 때 함께
```

1과 2를 한 커밋에 묶지 않는다 — 성격이 다르고(기능 버그 vs 성능),
`.claude/rules/common/git-workflow.md`의 "작업 단위 하나" 원칙에 어긋난다.

---

## 착수 전 미결 사항

### 1. Redis 인스턴스 조달 (미정)

- **Railway Redis 플러그인** — 기존 MySQL 플러그인과 같은 방식.
  `REDIS_URL`을 내부 호스트로 주입받는다. `railway.md`의 기존 서술과 일관됨.
- 결정되면 `.claude/rules/common/railway.md`의 환경변수 표에 `REDIS_URL` 추가 필요.

### 2. 로컬 개발 환경 분기 (미정)

두 갈래이고 트레이드오프가 분명하다.

| 방식 | 장점 | 단점 |
|---|---|---|
| 로컬도 Redis 필수 (docker compose) | 로컬 = 운영. 분기 코드 0 | 개발자가 Redis를 띄워야 함 |
| `NODE_ENV`로 메모리/Redis 분기 | Redis 없이 개발 가능 | 분기 코드 증가, **로컬에서 재현 안 되는 버그 발생** |

후자는 `S3Service`가 이미 쓰는 패턴(로컬 디스크 / R2)이라 일관성은 있다.
다만 인증코드는 **재시작 시 소실이 바로 그 버그**인데, 메모리 폴백을 두면
로컬에서 영원히 재현되지 않는다. 스토리지 분기와 성격이 다르다.

→ **추천: 인터페이스(`CodeStore`)를 두고 구현을 갈아끼우되, 로컬 기본값도 Redis.**
   docker compose로 `redis:7-alpine` 한 줄이면 진입 장벽이 낮다.

### 3. 테스트 영향

`auth.service.spec.ts`는 36개 테스트가 있고 `common/testing.md`상 인증은 커버리지
하한이 높은 영역이다. `verificationMap`을 직접 만지는 테스트가 아니라 공개 메서드
(`sendVerification`→`verifyCode`→`register`)를 통해 검증한다면, 저장소를 인터페이스로
빼고 인메모리 구현을 주입하는 것으로 **기존 테스트를 거의 그대로 유지**할 수 있다.
착수 시 이 가정을 먼저 확인한다.

`testing-jest.md`의 가짜 타이머 규칙(TTL 만료 검증 후 `useRealTimers` 복원)이
그대로 적용된다.

---

## MCP — 별건이며, 현재 넣을 것이 없다

MCP는 Claude(개발 도구)가 쓰는 프로토콜이지 Planit 사용자에게 가는 기능이 아니다.
두 가지가 혼동되기 쉽다.

- **Claude Code에 MCP 서버 연결** — 개발 편의 (예: DB 직접 조회). 제품 기능 아님
- **Planit이 MCP 서버를 제공** — 외부 AI가 Planit 일정을 읽게 하는 것.
  사용자 기반이 없는 현재 만들 이유가 없다

현재 세션에 claude.ai Gmail·Google Calendar·Google Drive 커넥터가 **인증 대기** 상태로
떠 있으나, 비대화형 세션이라 OAuth를 진행할 수 없다. 사용하려면 claude.ai 커넥터
설정에서 직접 인증해야 한다. 다만 Planit 개발에 필요한 항목은 아니다.

**결론: Redis는 실재하는 버그를 고치므로 도입한다. MCP는 현 시점 도입 근거가 없다.**
