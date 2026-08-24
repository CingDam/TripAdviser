# Jest 테스트 규칙 (server)

판단 기준·우선순위·변이 테스트는 `common/testing.md`를 따른다. 여기는 Jest 작성 패턴만 둔다.

## 서비스 테스트

Repository를 mock provider로 주입한다. DI 구조가 원래 이걸 위해 있다.

```typescript
const mockRepo = () => ({
  findOne: jest.fn(),
  create: jest.fn((data: unknown) => data),
  save: jest.fn((data: unknown) => data),
  remove: jest.fn(),
});

const module = await Test.createTestingModule({
  providers: [
    PlanService,
    { provide: getRepositoryToken(Plan), useFactory: mockRepo },
    { provide: PexelsService, useFactory: mockPexels },
  ],
}).compile();
```

**mock은 실제 서비스의 메서드를 전부 채운다.** 일부만 채우면 나중에 그 분기를
타는 테스트를 추가하는 순간 `undefined is not a function`으로 깨진다.

### 트랜잭션 테스트

`manager.transaction`이 콜백을 즉시 실행하게 만들어, 실제 트랜잭션 없이
콜백 내부 로직(권한 검사 순서, 삭제 후 삽입)만 검증한다.

```typescript
manager: {
  transaction: jest.fn((cb: (em: unknown) => unknown) => cb(em)),
}
```

권한 검사가 삭제보다 **먼저** 일어나는지 반드시 확인한다 — 순서가 뒤바뀌면
남의 일정이 지워진 뒤에 예외가 난다.

```typescript
await expect(service.updateFull(1, OTHER_USER, dto)).rejects.toThrow(ForbiddenException);
expect(em.delete).not.toHaveBeenCalled();  // 이 줄이 핵심
```

---

## DTO 테스트

DTO만 단독으로 검증할 때는 `reflect-metadata`를 직접 임포트한다 — 다른 spec은
`@nestjs/testing`이 간접 로드해주지만 DTO만 쓰는 파일은 로드되지 않아
`Reflect.getMetadata is not a function`으로 죽는다.

```typescript
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

// main.ts의 전역 ValidationPipe와 같은 옵션으로 검증한다
const errors = await validate(plainToInstance(SavePlanDto, payload), { whitelist: true });
```

DB 컬럼 길이(`VARCHAR(45)` 등)와 DTO의 `@Length` 상한이 어긋나면 저장 시점에 터지므로,
경계값(상한·상한+1·빈 문자열)을 함께 검증한다.

## 시간 의존 로직

TTL·만료를 검증할 때는 가짜 타이머를 쓰고, **반드시 `afterEach`에서 복원**한다.
복원하지 않으면 뒤따르는 테스트의 시간이 오염된다.

```typescript
afterEach(() => {
  jest.useRealTimers();
});

it('만료된 코드는 거부한다', () => {
  jest.useFakeTimers();
  jest.setSystemTime(Date.now() + CODE_TTL_MS + 1000);
  expect(() => service.verifyCode(EMAIL, code)).toThrow(BadRequestException);
});
```
