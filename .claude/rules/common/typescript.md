# TypeScript 규칙

## `any` 사용 금지

타입을 모를 때는 `unknown`을 쓰고 타입 가드로 좁힌다.

```ts
// X
catch (error: any) { console.log(error.message) }

// O
catch (error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
}
```

## `as any` 절대 금지

타입 단언은 타입이 확실한 경우에만 `as SomeType` 형태로만 쓴다.

```ts
// X
const data = response as any;

// O — 인터페이스가 정의된 경우에만
const data = response as ApiResponse;
```

## 매직 넘버·문자열 금지

의미 있는 값은 상수로 분리하고 단위·의도를 명시한다.

```ts
// X
setTimeout(fn, 3500);

// O
const TOAST_DURATION_MS = 3500;
setTimeout(fn, TOAST_DURATION_MS);
```

## 파일 크기 — 500줄 상한

한 파일은 **500줄(빈 줄·주석 제외)을 넘기지 않는다.** 넘기면 리뷰·수정 범위가 커지고 한 파일이 여러 책임을 갖게 된다.
테스트 파일(`*.spec.ts`·`*.test.ts`)은 예외 — 경우마다 준비 코드가 반복돼 길어지는 게 자연스럽다.

- eslint `max-lines`(client·server `eslint.config.mjs`)가 경고로 잡는다. 기존 초과 파일을 나눈 뒤 `error`로 올린다
- 나눌 때는 책임 단위로 — 훅(`hooks/useXxx`), 하위 컴포넌트, 순수 함수(`utils/`), 서비스의 보조 클래스. 줄 수만 맞추려고 임의로 자르지 않는다
- 새로 쓰는 코드가 상한을 넘게 만들면 같은 작업 안에서 나눈다

함수·컴포넌트 하나가 한 화면에 다 보이지 않을 정도로 길어지면 분리를 고려한다.
