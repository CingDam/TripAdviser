# NestJS (server) 규칙

## 아키텍처 — MVVM 레이어드 패턴

NestJS 서버는 MVVM의 서버 사이드 버전인 **레이어드 아키텍처**로 구성한다.

| 레이어 | 파일 | 역할 | 금지 사항 |
|---|---|---|---|
| **Controller** (View) | `*.controller.ts` | HTTP 요청 수신, 응답 반환, 인증 가드 | 비즈니스 로직, DB 접근, 조건 분기 |
| **Service** (ViewModel+Model) | `*.service.ts` | 비즈니스 로직, DB 쿼리, 예외 처리 | HTTP 관련 코드 |
| **DTO** | `dto/*.dto.ts` | 요청 스키마 정의, 입력 검증 | 로직 포함 금지 |
| **Entity** | `entities/*.entity.ts` | DB 테이블 매핑 | 로직 포함 금지 |

```
// X — Controller에 비즈니스 로직
@Get(':id')
async findOne(@Param('id') id: number) {
  const post = await this.repo.findOne({ where: { id } }); // DB 직접 접근
  if (!post) throw new NotFoundException();                 // 예외 처리
  return post;
}

// O — Controller는 위임만
@Get(':id')
findOne(@Param('id', ParseIntPipe) id: number) {
  return this.communityService.findOne(id); // Service에 위임
}
```

## 구조

```
src/
├── app.module.ts          루트 모듈 — 기능 모듈을 여기서 import
└── {feature}/
    ├── {feature}.module.ts
    ├── {feature}.controller.ts   HTTP 라우팅만
    ├── {feature}.service.ts      비즈니스 로직
    └── dto/
        ├── create-{feature}.dto.ts
        └── update-{feature}.dto.ts
```

새 기능은 반드시 독립 모듈로 분리한다. `AppModule`에 직접 로직을 작성하지 않는다.

## DTO

요청/응답 스키마는 DTO 클래스로 정의하고 `class-validator` 데코레이터로 검증한다.
```typescript
// X — 타입 없이 바로 받음
@Post() create(@Body() body: any) {}

// O
@Post() create(@Body() createDto: CreateItineraryDto) {}
```

## 에러 처리

NestJS 내장 예외를 사용한다. 커스텀 에러 메시지를 `throw new Error()`로 던지지 않는다.
```typescript
// X
throw new Error('찾을 수 없음');

// O
throw new NotFoundException('일정을 찾을 수 없습니다');
```

## 포트

클라이언트(Next.js)가 `3000`을 점유하므로 server는 반드시 `3001`을 사용한다.
`server/.env`에 `PORT=3001`을 명시적으로 설정하고, 클라이언트 `api.config.ts`의 `NEXT_NEST_URL` 기본값(`:3001`)과 맞춘다.

## TypeORM Entity

`nullable: true` 컬럼은 반드시 `type`을 명시한다.
TypeORM이 `string | null` 유니온을 리플렉션으로 읽으면 `Object`로 인식해 런타임 에러가 발생한다.
빌드는 통과하지만 서버 시작 시 `DataTypeNotSupportedError`로 터진다.

```typescript
// X — type 없으면 런타임에 DataTypeNotSupportedError
@Column({ length: 255, nullable: true })
profileImg: string | null;

// O
@Column({ type: 'varchar', length: 255, nullable: true })
profileImg: string | null;
```

nullable이 아닌 컬럼은 TypeScript 타입에서 추론 가능하므로 생략 가능.

## TypeORM WHERE — null 조건

`where` 절에 `null`을 직접 쓰면 타입 오류가 발생한다. `IsNull()`을 사용한다.

```typescript
// X — TS2322 타입 오류
where: { parent: null }

// O
import { IsNull } from 'typeorm';
where: { parent: IsNull() }
```

## Floating Promise

`void`를 붙이지 않은 Promise는 eslint `no-floating-promises` 에러가 발생한다.
`bootstrap()` 같은 최상위 async 함수 호출에 반드시 `void`를 붙인다.

```typescript
// X
bootstrap();

// O
void bootstrap();
```

## TypeORM createQueryBuilder — orderBy 컬럼명

`orderBy()`에는 DB 컬럼명(snake_case)이 아닌 **Entity 프로퍼티명(camelCase)**을 사용한다.
snake_case로 쓰면 TypeORM이 메타데이터를 찾지 못해 `Cannot read properties of undefined (reading 'databaseName')` 런타임 오류가 발생한다.

```typescript
// X — DB 컬럼명 사용 → 런타임 오류
qb.orderBy('p.updated_at', 'DESC');

// O — Entity 프로퍼티명 사용
qb.orderBy('p.updatedAt', 'DESC');
```

## TypeORM createQueryBuilder — orderBy alias 금지

`addSelect`로 만든 alias를 `orderBy`에 넘기면 TypeORM이 Entity 컬럼 메타를 찾지 못해
`Cannot read properties of undefined (reading 'databaseName')` 런타임 오류가 발생한다.
빌드는 통과하지만 해당 엔드포인트 호출 시 500으로 터진다.

```typescript
// X — alias를 orderBy에 사용하면 런타임 오류
qb.addSelect((sub) => sub.select('COUNT(dp.id)').from(...), 'placeCount')
  .orderBy('placeCount', 'DESC');

// O — orderBy에 서브쿼리 SQL 인라인 사용
qb.orderBy(
  '(SELECT COUNT(dp.day_plan_num) FROM tb_day_plan dp WHERE dp.plan_num = p.plan_num)',
  'DESC',
);
```

## 조인 + 페이지(take/skip) + 계산값 정렬 — 두 단계로 조회한다

`leftJoinAndSelect`(특히 1:N) + `take`/`skip` + 서브쿼리 `orderBy`를 한 쿼리에 넣으면, TypeORM이 페이지용
DISTINCT 쿼리를 만들며 서브쿼리를 별칭으로 해석해 `"(SELECT COUNT(dp" alias was not found`로 500이 난다.
빌드·단위 테스트는 통과하고 그 정렬을 고르는 순간에만 터진다(공개 일정 '장소 많은순', 커뮤니티 '인기순').

```typescript
// X — 조인 + take + 서브쿼리 정렬
qb.leftJoinAndSelect('p.dayPlans', 'dp').take(20)
  .orderBy('(SELECT COUNT(*) FROM tb_day_plan dp WHERE dp.plan_num = p.plan_num)', 'DESC');

// O — ① 조인 없이 id만 정렬·제한(getRawMany, 별칭 정렬 가능) ② 그 id로 관계 조회 ③ ①의 순서로 되돌림
const ids = (await repo.createQueryBuilder('p').select('p.plan_num', 'id')
  .addSelect('(SELECT COUNT(*) ...)', 'place_count').orderBy('place_count', 'DESC')
  .limit(20).getRawMany<{ id: number }>()).map((r) => Number(r.id));
const rows = await repo.find({ where: { planNum: In(ids) }, relations: [...] });
```

예: `PlanService.findPublic`, `CommunityService.findAll`. 실제 MySQL(MariaDB)로 두 정렬을 모두 호출해 확인했다.

## ai-server 프록시 HttpModule 타임아웃 — 다운스트림 상한과 맞춘다

`HttpModule.register({ timeout })`는 모든 요청에 적용되는 **전역 기본값**이다.
ai-server의 무거운 엔드포인트(generate: 최대 60초)가 이 기본값(예: 30초)보다 오래 걸리면,
ai-server가 정상 작업 중인데 프록시가 먼저 끊어 502(BadGateway)가 난다.
빌드는 통과하고 빠른 호출은 멀쩡하나, 생성이 30초를 넘기는 순간 운영에서 항상 터진다.

```typescript
// X — 모듈 기본 30초. generate(ai-server 60초 상한)를 못 기다려 502
HttpModule.register({ timeout: 30_000 })
// forwardGenerate에 per-request timeout 미지정 → 30초 기본값 적용

// O — 느린 엔드포인트는 per-request로 다운스트림 상한 + 여유를 준다
//   ai-server llm_timeout_generate=60 → 프록시 65초 (네트워크·직렬화 여유 5초)
this.httpService.post(url, dto, { headers, timeout: 65_000 })
```

원인: 프록시 타임아웃과 다운스트림(ai-server) 타임아웃을 따로 관리하면 어긋난다.
ai-server의 `llm_timeout_*` 값을 바꿀 때 프록시 per-request timeout도 함께 확인한다.
SSE 스트림(`pipeStreamChat`)은 `timeout: 0`으로 끄되, 단발 요청은 상한을 둬 행(hang) 시 무한 대기를 막는다.

## synchronize: false — 엔티티 변경은 SQL도 함께 써야 한다

`app.module.ts`의 TypeORM 설정은 `synchronize: false`다. **엔티티에 컬럼을 추가해도
DB에 자동 반영되지 않는다.** 빌드·테스트는 전부 통과하고, 배포 후 해당 컬럼을 읽는
쿼리가 실행되는 순간 `ER_BAD_FIELD_ERROR`로 터진다.

```typescript
// X — 엔티티만 고치고 끝내면 운영에서 Unknown column 'role' in 'field list'
@Column({ type: 'enum', enum: Role, default: Role.User })
role!: Role;
```

```sql
-- O — document/migration_*.sql에 ALTER를 함께 작성하고 배포 전 실행한다
ALTER TABLE `tb_user`
  ADD COLUMN `role` ENUM('user','admin') NOT NULL DEFAULT 'user' AFTER `is_verified`;
```

마이그레이션 도구를 쓰지 않으므로 `document/`의 SQL 파일이 유일한 스키마 이력이다.
엔티티를 고쳤으면 `document/migration_{기능}.sql` 추가와 `rules/server/database.md`
갱신까지가 한 작업 단위다.

## Redis에 만료 상태를 둘 때 — 값 갱신은 KEEPTTL로

인증코드처럼 "TTL이 곧 보안 제한"인 값은, 값을 갱신할 때 TTL을 다시 주면
**만료가 무한히 연장된다.** 코드를 반복 재인증하는 것만으로 5분 제한이 무력화된다.
빌드·기존 테스트는 전부 통과하므로 조용히 새어나간다.

```typescript
// X — 인증 성공이 만료를 5분 연장한다. 반복하면 제한이 사라진다
await this.redis.set(key, JSON.stringify({ ...entry, verified: true }), 'PX', TTL_MS);

// O — KEEPTTL로 값만 교체하고 남은 만료 시간을 유지한다
await this.redis.set(key, JSON.stringify({ ...entry, verified: true }), 'KEEPTTL');
```

만료 시각을 값 안에도 함께 저장하지 않는다 — TTL과 두 벌로 관리돼 어긋난다.
만료 판정은 Redis TTL 하나에만 맡긴다.

### 용도별로 장애 대응이 반대다

```typescript
// 인증·권한 — 실패를 전파한다. 삼키면 인증이 조용히 우회된다
await this.redis.set(key, value, 'PX', ttl);

// 캐시 — 실패를 삼키고 원본을 호출한다. 캐시가 없어도 기능은 동작해야 한다
try { await this.redis.get(key); } catch { /* 무시하고 API 직접 호출 */ }
```

## 권한 검사는 JWT가 아닌 DB에서 읽는다

JWT에 role을 넣으면 **토큰을 회수할 수 없어** 권한 강등이 만료(`JWT_EXPIRES_IN=7d`)까지
반영되지 않는다. 계정 탈취·권한 오부여 시 최대 7일간 관리자로 동작한다.

```typescript
// X — 토큰의 role을 신뢰. DB에서 강등해도 소용없다
if (req.user.role !== 'admin') throw new ForbiddenException();

// O — @Roles가 붙은 엔드포인트에서만 DB 조회 (호출 빈도가 낮아 비용 무시 가능)
const user = await this.userRepo.findOne({
  where: { userNum },
  select: { userNum: true, role: true },
});
if (!user || !required.includes(user.role)) throw new ForbiddenException();
```

관리자 승격 API는 만들지 않는다 — DB 직접 UPDATE만 허용해 권한 상승 경로를 없앤다.

## 일정(Plan) 도메인 규칙 — `plan/domain/`

DDD는 규칙이 많은 일정에만 적용한다(나머지 CRUD 모듈은 계층형 그대로).

- 일정 데이터 규칙(기간, 날짜별 순서, 좌표, 컬럼 길이, 복제 제목)은 `TripPeriod`·`Itinerary`·`copiedPlanName`에만 둔다 — 서비스·클라이언트에 같은 검증을 다시 쓰지 않는다
- 도메인은 Nest를 모른다 — 위반은 `DomainRuleError`로 던지고 `AllExceptionsFilter`가 400으로 바꾼다
- 검증은 쓰기·외부 조회보다 **먼저** — 위반이면 DB가 바뀌지 않아야 한다 (테스트로 고정)

## TypeScript

클라이언트와 동일한 규칙 적용:
- `any` 금지 → `unknown` + 타입 가드
- 매직 넘버 상수 분리
- `console.log` 커밋 금지

## 새 컨트롤러

- 클래스에 `@ApiTags('한국어 이름')`을 단다 — Swagger(`/api/docs`) 묶음 이름. DTO에는 `@ApiProperty`를 달지 않아도 된다(플러그인이 class-validator로 만든다)
- 모니터링·헬스체크처럼 자주 불리는 엔드포인트는 `@SkipThrottle()` — 429를 장애로 오판한다
