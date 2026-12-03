---
name: Railway 배포 규칙
description: Railway 모노레포 배포 설정 및 환경변수 관리 규칙
type: project
---

# Railway 배포 규칙

이 프로젝트는 Railway에 **3개 서비스**로 분리 배포한다.

```
client/      → Railway Service "Next"   (tripit.up.railway.app)
server/      → Railway Service "Nest"   (nest-production-504b.up.railway.app)
ai-server/   → Railway Service "fastApi"
             + Service "MySQL" (mysql-volume) · "Redis" (redis-volume)
```

## 배포 구조

Railway 대시보드에서 각 서비스마다 **Root Directory**를 다르게 설정해 모노레포를 운영한다.

| 서비스 | Root Directory | Build | Start |
|---|---|---|---|
| Next | `client` | `npm run build` | `npm start` |
| Nest | `server` | `npm run build` | `npm run start:prod` |
| fastApi | `ai-server` | `pip install -r requirements.txt` | `uvicorn main:app --host 0.0.0.0 --port $PORT` |

## 환경변수 — Nest (server)

```env
PORT=3001
DB_HOST=<Railway MySQL 내부 호스트>
DB_PORT=3306
DB_USER=tripit
DB_PASSWORD=<비밀번호>
DB_NAME=tripit
MONGODB_URI=mongodb+srv://<user>:<pw>@<host>/<db>?appName=<app>
JWT_SECRET=<강력한 랜덤 키>
JWT_EXPIRES_IN=7d
REDIS_URL=${{Redis.REDIS_URL}}
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=<이메일>
MAIL_PASS=<앱 비밀번호>
CLIENT_URL=https://tripit.up.railway.app
```

## 환경변수 — Next (client)

```env
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=<API Key>
NEXT_PUBLIC_GOOGLE_MAPS_ID=<Map ID>
NEXT_PUBLIC_NEST_URL=https://nest-production-504b.up.railway.app
NEXT_PUBLIC_FASTAPI_URL=https://<fastApi Railway 도메인>
```

> 링크 미리보기 절대 주소는 `NEXT_PUBLIC_SITE_URL`(없으면 `https://tripit.up.railway.app`). 일정 미리보기 이미지(`opengraph-image.tsx`)는
> `node_modules/pretendard`의 OTF를 읽으므로 `pretendard`를 dependencies에서 빼지 않는다.

> 영업시간(`regularOpeningHours`)은 Place Details **Enterprise**($20/1천 건, 무료 월 1천 건)라 Nest `OpeningHoursService`가 Redis에 7일 캐시하고,
> 일정 화면 경고와 ai-server 정렬 검사가 이걸 같이 쓴다. 장소 검색(resolve) 필드에 섞지 않는다 — 요청 전체가 Enterprise로 과금된다.
> Cloud Console 할당량에서 Places 상세 호출 상한을 함께 설정한다.

> 자동생성의 장소 확인(resolve)은 `displayName`·`formattedAddress`·`location`을 받아 **Text Search Pro**(유료)다 — 옛 주석의 'Basic 무료'는 틀렸다.
> 생성은 ai-server가 고른 장소만 확인한다(못 찾으면 예비 후보로 대체, `day_selector`). resolve 캐시는 24시간 — 이름·주소까지 담겨 약관 확인 전에는 늘리지 않는다.

> 환율은 open.er-api.com(무인증·무료)을 쓰므로 API 키 환경변수가 필요 없다.

> `NEXT_PUBLIC_` 접두사는 빌드 시 번들에 포함되므로 **빌드 전**에 Railway에 설정해야 한다.

## 환경변수 — fastApi (ai-server)

```env
GEMINI_API_KEY=<Gemini API Key>
INTERNAL_SECRET=<Nest와 같은 값>               # Nest ↔ ai-server 내부 호출 인증 — 두 서비스가 같아야 한다
NEST_URL=http://${{Nest.RAILWAY_PRIVATE_DOMAIN}}:3001   # 장소 검색 tool·턴 기록이 Nest를 부른다
CLIENT_URL=https://tripit.up.railway.app
```

`NEST_URL`이 없으면 기본값 `localhost:3001`로 가서 턴 기록이 `ConnectError`로 조용히 실패한다(2026-12-03 확인).
값에 `http://`가 빠지거나 따옴표가 들어가면 `UnsupportedProtocol`이 난다. 바꾼 뒤엔 Railway에서 Deploy를 눌러야 반영된다.
둘 다 정렬의 근처 역·도보시간 조회도 막아, 이동수단을 AI 추정으로 대신 채운다(로그 `이동수단 판단 완료 — … AI폴백:N`이 커진다).
모델 이름(`AGENT_*_MODEL` 등)은 `config.py` 기본값을 쓰므로 넣지 않는다.

## 헬스체크 · API 문서 (Nest)

- `GET /api/health` — 생존 확인. 프로세스가 떠 있으면 항상 200(의존성 안 봄). `railway.json`의 `healthcheckPath`(타임아웃 300초). 2026-12-02 DB·Redis까지 보던 버전이 배포 헬스체크를 계속 실패시켜 분리했다
- `GET /api/health/ready` — MySQL `SELECT 1`·Redis `PING`(각 2초 상한), 둘 다 되면 200 아니면 503. 외부 모니터링용, 배포 헬스체크에 쓰지 말 것. MongoDB(채팅)는 일부러 뺐다
- `GET /api/docs` — Swagger. 운영(`NODE_ENV=production`)에서는 `SWAGGER_ENABLED=true`일 때만 열린다(관리자 API까지 보이므로). DTO 스키마는 `nest-cli.json`의 swagger 플러그인이 class-validator 데코레이터로 만든다

## Redis (Nest)

인증코드·소셜 연동 코드 저장소로 Redis를 쓴다. Railway **Redis 플러그인**을 추가하고
`REDIS_URL`을 내부 참조(`${{Redis.REDIS_URL}}`)로 주입한다.

프로세스 메모리(`Map`)에 두면 **재배포·크래시마다 진행 중이던 인증이 무효화된다**
(`railway.json`의 `restartPolicyType: ON_FAILURE`로 크래시 시 자동 재시작된다).

```
# X — 배포가 나가는 순간 사용자가 받은 인증 메일이 무효가 된다
private readonly verificationMap = new Map<string, VerificationEntry>();

# O — Redis에 TTL과 함께 저장. 만료 청소 로직도 불필요해진다
await this.codeStore.set(verifyKey(email), { code, verified: false }, CODE_TTL_MS);
```

- `maxmemory-policy`는 **`noeviction`을 유지한다** — 인증코드가 LRU로 축출되면
  사용자 인증이 조용히 깨진다. 만료는 각 키의 TTL로만 관리한다
  (Railway Redis 플러그인 기본값이 `noeviction`이라 별도 설정은 불필요 —
  플러그인 Data 탭에서 `CONFIG GET maxmemory-policy`로 확인할 수 있다)
- 로컬은 `docker compose up -d`로 같은 이미지를 띄운다 (환경별 분기 코드를 두지 않는다)

## CORS 관리

- NestJS: `CLIENT_URL` 환경변수로 허용 origin 지정 (`server/src/main.ts`)
- FastAPI: `CLIENT_URL` 환경변수로 허용 origin 지정 (`ai-server/main.py`)
- `CLIENT_URL`이 없으면 개발용 `http://localhost:3000` 폴백

## 주의사항

- Railway는 `PORT` 환경변수를 자동 주입한다 — 하드코딩 금지
- `requirements.txt`가 없으면 ai-server 빌드 실패 — 의존성 추가 시 반드시 업데이트
- Next.js `NEXT_PUBLIC_*` 변수는 빌드 시점에 번들에 포함 — 배포 후 변경 시 재배포 필요
- DB 연결은 Railway MySQL 플러그인 내부 호스트(`${{MySQL.MYSQL_HOST}}` 등) 사용 권장

## Google Routes API 비용 관리

자동생성의 역 삽입 회색지대 판단에 Routes API(`directions/v2:computeRoutes`, WALK)를 사용한다.
같은 `GOOGLE_MAPS_API_KEY`를 쓰지만 **Places와 별도 과금 SKU**다.

- FieldMask를 `routes.duration`만으로 제한해 Essentials 티어(월 1만 회 무료) 유지 — 폴리라인 등을 받으면 Pro 과금
- 회색지대(직선 0.8~2.5km) 구간만 호출하도록 제한 — 그 외 거리는 직선거리로 바로 판단
- **Google Cloud Console → API 및 서비스 → 할당량**에서 Routes API 일일/월 호출 상한을 반드시 설정 (예상치 못한 트래픽 과금 차단)

## Google Places searchText locationBias radius 상한

`places:searchText`의 `locationBias.circle.radius`는 **최대 50,000m(50km)** 다. 초과하면
요청 전체가 400으로 거부돼 resolve가 통째로 실패한다 (빌드는 통과, 배포 후 자동생성 전멸).

```ts
// X — 80km → 400 INVALID_ARGUMENT로 모든 resolve 실패
locationBias: { circle: { center, radius: 80 * 1000 } }

// O — bias는 50km 이하로, 그보다 먼 결과 폐기는 응답 좌표로 별도 검증
locationBias: { circle: { center, radius: 50_000 } }
```

원인: bias 반경(검색 선호)과 결과 검증 반경(폐기 기준)을 같은 상수로 쓰면, 검증을 넓게
잡으려고 키운 값이 API 상한을 넘는다. 둘을 분리한다 (`BIAS_RADIUS_M` vs `CITY_RADIUS_KM`).

## Pexels 도시 사진 — 영문 이름으로 검색

`PexelsService.fetchCityImageUrl`은 먼저 Geocoding(`language=en`)으로 도시·국가 영문 이름을 얻고,
그 이름으로 Pexels를 검색해 설명(alt)에 도시 이름이 든 사진을 고른다. 한글 검색어만 쓰면
엉뚱한 사진이 붙는다(시즈오카 → 음료, 광주 → 부산타워). 도시가 새로 생길 때만 호출하므로 Geocoding 비용은 미미하다.
이미 붙은 사진은 관리자 화면 `/admin/cities`(또는 `PATCH /api/city/:id/image`·`/api/city/images`)로 다시 받는다.
