# React / Next.js 규칙

## `useEffect` 의존성 배열

deps를 임의로 비우지 않는다. 외부 상태를 참조하지 않는 경우(마운트 1회 fetch, 초기화)만 `[]`로 놔둔다.
deps를 지우는 대신 함수를 컴포넌트 바깥으로 빼거나 `useCallback`을 올바르게 사용한다.

## 같은 id가 여러 목록에 나타날 수 있으면 컨테이너를 날짜·그룹 key로 재마운트

dnd-kit `SortableContext`(`useSortable({ id })`)와 React `key`는 **id가 전역 유일**이라고 가정한다.
자동생성에서 같은 역(동일 `place_id`)이 여러 날 하차역으로 들어가면, 탭을 전환해도 dnd-kit이
이전 날짜의 동일 id 노드를 정리하지 못해 **다른 날 항목이 현재 탭 상단에 잔존**한다.

```tsx
// X — 날짜만 바꾸면 같은 place_id 노드가 재사용돼 잔존
<DndContext onDragEnd={...}>
  <SortableContext items={normalPlaces.map((p) => p.place_id)}>

// O — 날짜 전환 시 DnD 트리를 통째로 재마운트
<DndContext key={selectedDate} onDragEnd={...}>
  <SortableContext items={normalPlaces.map((p) => p.place_id)}>
```

## `alert()` / `confirm()` 금지

`useSnackbar()` 훅의 `show(message, type)` 으로 대체한다.

```ts
// X
alert('저장되었습니다');

// O
const { show } = useSnackbar();
show('저장되었습니다', 'success');
```

타입: `'success' | 'error' | 'warning' | 'info'`

## 한글 입력 중 Enter — `isComposing` 가드 필수

한글(IME) 조합 중 Enter는 조합 확정 keydown까지 두 번 발생해 전송·저장·검색이 중복 실행된다.

```tsx
// X — '안녕' 전송 후 '녕'만 담긴 메시지가 한 번 더 간다
onKeyDown={(e) => e.key === 'Enter' && send()}

// O
onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && send()}
```

## 모바일 레이아웃 — 일정 페이지

- **전체 높이는 `h-dvh`** — `h-screen`(100vh)은 모바일 주소창·툴바까지 포함해 하단 탭바가 화면 밖으로 밀린다
- **3패널 전환은 `lg`(1024px)** — `md`(768px)면 폴더블 펼침·태블릿에서 20% 패널이 180px로 좁아져 깨진다. 그 미만은 하단 탭 레이아웃
- **모달은 `ModalOverlay`로** — 패널(`absolute`, `overflow-hidden`) 안에 `absolute inset-0`으로 그리면 모바일에선 헤더~탭바 높이로, 데스크톱에선 패널 폭(280px)으로 잘린다. 카드는 `w-full max-w-[..] max-h-full`
- **드래그는 `MouseSensor` + `TouchSensor`(delay)** — `PointerSensor`만 쓰면 모바일 브라우저가 터치를 스크롤로 가져가 `pointercancel`로 드래그가 끊긴다

## `'use client'` 최소화

서버 컴포넌트로 유지할 수 있으면 유지한다.
`useState`, `useEffect`, 브라우저 API(`window`, `document` 등)를 직접 쓸 때만 추가한다.

## `console.log` 커밋 금지

디버깅용 로그는 작업 후 반드시 제거한다.
서버에서 영속적으로 필요한 로그는 `console.error` / `console.warn`을 쓴다.
