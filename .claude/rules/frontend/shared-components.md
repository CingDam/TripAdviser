# 공용 컴포넌트 규칙

## 원칙

같은 UI나 로직이 **2곳 이상**에서 반복되면 `components/common/`에 공용 컴포넌트로 분리한다.
인라인으로 Tailwind 클래스를 복붙하지 않는다.

## 버튼

프로젝트 전체에서 반복되는 버튼 스타일은 `components/common/Button.tsx`로 통일한다.

```tsx
// X — 여러 파일에 동일한 스타일 중복
<button className="px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-colors cursor-pointer">
  저장
</button>

// O
<Button variant="primary" onClick={handleSave}>저장</Button>

// 링크(<Link>·<a>)가 버튼 모양이어야 하면 같은 규칙을 클래스로 받는다
<Link href="/cities" className={buttonClass('secondary', 'xl')}>여행지 둘러보기</Link>
```

스타일 원본은 `buttonStyles.ts` 하나다(`'use client'`가 없어 서버 컴포넌트에서도 import 가능).
크기는 `sm·md·lg` + 첫 화면 행동 유도용 `xl` — 페이지마다 버튼 클래스를 새로 쓰지 않는다.

### variant 기준

| variant | 용도 | 라이트 | 다크 |
|---|---|---|---|
| `primary` | 주요 액션 (저장, 검색, 추가) | `bg-[#2563EB] text-white` | `dark:bg-[#2563EB]` |
| `secondary` | 보조 액션 | `border border-[#DBEAFE] text-[#0f172a]/70` | `dark:border-white/10 dark:text-white/55` |
| `ghost` | 최소 강조 (취소, 닫기) | `text-[#0f172a]/65 hover:text-[#0f172a]` | `dark:text-white/55` |
| `danger` | 삭제·초기화 | `border border-[#DBEAFE] text-[#0f172a]/65 hover:border-red-300 hover:text-red-500` | — |

## 현재 공용 컴포넌트 목록

`client/src/components/common/`:

| 파일 | 역할 | 사용법 |
|---|---|---|
| `ThemeProvider.tsx` | 다크모드 상태 | `useTheme()` → `{ theme, toggle }` |
| `SnackbarProvider.tsx` | 토스트 알림 | `useSnackbar()` → `show(msg, type)` |
| `Header.tsx` | 전역 헤더 | 레이아웃에서 자동 포함 |
| `Footer.tsx` | 전역 푸터 | `(main)` 레이아웃에서만 포함 |
| `buttonStyles.ts` | 버튼 스타일 단일 출처 | `buttonClass(variant, size)` — 버튼 모양 링크용 |
| `CityPhotoCard.tsx` | 도시 사진 카드(메인 가로 목록·여행지 목록) | 사진(DB `imageUrl`, Pexels)이 있으면 아래만 어둡게 깔고 흰 글자, 없으면 중립 배경 + 본문색. `cityPlanHref(city)`로 일정 만들기 링크 |
| `AutoRail.tsx` | 한 장씩 넘어가는 가로 목록(메인 인기 도시) | `<AutoRail label>`에 `<li className="snap-start ...">`를 넘긴다. 3.5초마다 한 장, 끝이면 처음으로. 호버·터치·포커스 중엔 건너뛰고, 정지/이전/다음 버튼이 있다(WCAG 2.2.2). 동작 줄이기면 자동 넘김 없음 |
| `ModalOverlay.tsx` | 화면 전체 모달(body 포탈, Esc, 포커스 이동·가두기·복귀) | **모든 모달**은 이걸로 감싼다(헤더의 모바일 메뉴는 모달이 아니라 예외). `label` 필수. `onClose`는 바깥 클릭과 Esc, `onEscape`만 주면 Esc로만 닫힌다. 모달 안의 목록·팝업은 Esc에서 `preventDefault()`를 불러야 그것만 닫힌다 |

그 밖의 공용 모듈:

| 경로 | 역할 |
|---|---|
| `components/info/InfoPage.tsx` | 약관·처리방침·FAQ·공지·문의 페이지 레이아웃(`InfoPage`·`Section`·`Bullets`), 문의 URL·시행일 상수 |
| `lib/cities.ts` | `getCities()` — 서버 컴포넌트용 도시 목록(메인·여행지 목록 공용). 실패하면 빈 배열 |
| `components/plans/CategoryIcon.tsx` | 장소 종류 → lucide 아이콘(관광지·식당·카페…). 이모지 대신 쓴다 |
| `lib/publicMeta.ts` | 링크 미리보기용 서버 조회(`getPublicPlanMeta`·`getPostMeta`, 5분 캐시)와 `planSummary`·`nightsDays` |
| `components/plans/PlanExportMenu.tsx` | 일정 내보내기 — .ics(`utils/planExport.buildIcs`)·이미지(html-to-image, 화면 밖 요약 카드)·오프라인 안내. 일정 보기 두 화면 공용 |
| `components/plans/hooks/useOpeningHours.ts` | place_id → 영업시간(periods). Nest `POST /api/place-search/opening-hours`(7일 캐시)에서 묶어 받는다 — Places SDK로 직접 부르지 않는다(상위 요금이 사용자·세션마다 반복) |
| `utils/openingHours.ts` | `hoursConflict(periods, date, slot)` — 시간대(오전 9–12·점심 12–14·오후 14–18·저녁 18–21·야간 21–24)에 문을 여는지. 정보가 없으면 판단하지 않는다. 기준을 바꾸면 ai-server `services/hours_check.py`도 같이 |
| `utils/dayLoad.ts` | `dayLoad(places, useCar)` — 하루 이동시간(직선 추정) 합·장소 수로 과밀 경고(이동 3시간·장소 8곳 초과) |
| `utils/slotLayout.ts` | `arrangeWithSlots(dayPlaces, normals, dayIndex, totalDays)` — 일반 장소 순서를 바꾸는 모든 경로(정렬·드래그·자동생성·챗봇 제안)는 이걸로 슬롯을 다시 붙인다. 슬롯 위치 규칙은 여기에만 둔다 |
| `components/plans/ai-chat/appActions.ts` | 챗봇이 [버튼]으로 부를 수 있는 화면 동작 목록(`sort_day` …) — 카드 문구·실행 가능 여부·실행 함수. ai-server `propose_app_action.APP_ACTIONS`와 이름을 맞춘다 |
| `components/plans/hooks/useDaySort.ts` | `sortDay(date)`·`canSortDay(date)` — 한 날짜 AI 정렬 + 하차역(스토어 직접 읽음). 일정 패널 정렬 버튼과 챗봇 [정렬]이 같이 쓴다 |
| `utils/aiSort.ts` | `sortDayPlaces(places, date, signal?)` — `/ai/sort` 호출 + 응답 변환 |
| `utils/transitStops.ts` | 일정 구간 하차역 넣기(`insertTransitStops`) — 챗봇 생성(일정 패널 'AI로 채우기'도 챗봇으로 넘긴다)·정렬 버튼(`useDaySort`) 공용, 항상 정렬 **뒤에** 부른다. 넣은 역에는 화면 전용 `autoTransit` 표시 — 다시 정렬할 때 빼고 새로 넣는다. 기준은 ai-server `transit_service`와 같다(0.8km / 2.5km / 도보 15분) |

## 공용 상수

반복되는 값은 `client/src/constants/`에 모은다.

| 파일 | 내용 |
|---|---|
| `dayColors.ts` | 일자별 색상 팔레트, `getDayColor(date, dayPlans)` |
| `placeTypes.json` | Google Places 타입 → 한국어 라벨·색상 매핑 |

새로운 공용 상수가 필요하면 인라인에 박지 말고 이 디렉터리에 추가한다.
