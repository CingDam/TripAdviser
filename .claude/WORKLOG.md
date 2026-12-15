# Work Log

> 세션 시작: 2026-04-16
> 마지막 업데이트: 2026-12-16 08:32

## 다음 할 일 (2026-12-04 정리 — 위에서부터)

### A. 바로 할 수 있는 작은 개선
- [ ] 회원 탈퇴 안내 문구 갱신 — FAQ·개인정보 처리방침·문의 페이지가 아직 '문의하기로 요청'이라고 안내함 → 마이페이지에서 직접 탈퇴로
- [ ] 챗봇 답변 👍/👎 — 평가만 남기고 질문 원문은 남기지 않는다. 어떤 기능(검색·정렬·생성)의 답이 별로인지 가늠
- [ ] AI 일정 '되돌리기' — 자동생성·[정렬] 직전 상태를 하나 기억해 되돌리기 버튼(화면만)
- [ ] 챗봇 머리 아이콘 버튼 44px — 지금 32px, 리뷰 두 번 지적(접근성)
- [ ] 평가 채점 오탐 — '이치란 라멘 도톤보리점'이 일정의 '도톤보리'와 이름이 겹쳐 재추천으로 채점됨

### B. 운영
- [ ] 관리자 운영 숫자 화면 — 챗봇 보정·실패·422·502 횟수를 하루 단위로. 같이 턴 기록에서 질문 원문 빼기(개인정보)
- [ ] 이탈 지점 측정 — 일정 만들기 4단계 중 어디서 그만두는지, AI 생성 → 저장 비율(숫자만)

### C. 서비스 확장
- [ ] '이 일정 그대로 쓰기' 앞세우기 — 복제 기능은 있음. 도시 페이지·메인에 인기 일정, 날짜만 고르면 내 일정으로
- [ ] 여행 중 모드('오늘') — 여행 날짜면 지금 갈 곳·다음 이동·영업시간 경고, 구글 지도 길안내로
- [ ] D-day 알림·준비물 체크리스트 — 출발 7일 전·비 예보 알림, 도시·계절별 준비물
- [ ] 비 오는 날 미리 제안 — 비 예보 날의 야외 장소를 실내로 바꾸자고(날씨 조회·교체 버튼 재사용)
- [ ] 여행 기록 → 커뮤니티 후기 — 다녀온 일정에 장소별 사진·한 줄 메모를 붙여 후기 글로
- [ ] 함께 편집 + 경비 나누기 — 링크로 동행과 보기·편집, 쓴 돈 정산(가장 큼)
- [ ] 도시 페이지 검색 유입 — 공개 일정·후기로 '도시 N박 일정' 검색에 걸리게
- [ ] (나중) 예약 제휴 링크 — 숙소·투어·교통권

## 기능 목록

- [x] Next.js 보안 패치 15.5.29 → 15.5.31 (2026-12-16) — 12-15 공개된 보안 공지 8건(Server Action 리다이렉트 자격 증명 노출·이미지 최적화 DoS·HEAD 스트리밍 DoS·middleware 우회·prefetch XSS 등) 대응. npm audit fix로 ws 8.23.2(socket.io-client 경유)도 올림. 남은 audit 경고는 Next 내장 postcss(빌드 시점, Next 16에서만 해결) — 16 전환은 별도 작업. lint·build 통과
- [x] 챗봇이 '빼 드릴게요'만 하고 버튼이 없던 문제 (2026-12-07) — 버튼 보정이 답변에 [적용]·[생성] 글자가 있을 때만 돌아, '제외해 드릴게요'처럼 변경을 약속한 답변은 tool 누락을 못 잡았다(--repeat 3에서 5회). 변경 약속 문구도 보정 대상에 넣고, 보정도 실패하면 직접 수정 안내를 붙인다(flag edit_promise_unfulfilled). 해당 4문항 재평가 11/12(전 6/12). 남은 1회는 답변이 비어 기본 문구로 끝난 다른 원인
- [x] 정정 요청이 일정의 '도톤보리'를 지우는 교체 제안이 됨 (2026-12-07) — '점심 말고 저녁' 정정에서 일정에 없는 '이치란 라멘 도톤보리점'을 지우려 하자 삭제 대상 찾기(양방향 부분 일치)가 관광지 '도톤보리'에 맞췄다. 지울 이름이 장소 이름 안에 든 경우(약칭)만 보도록 ai-server proposal_check·client ActionCard 둘 다 한 방향으로. 재평가 flex_correction 0/3→3/3, 교체 문항 포함 20/21. 클라이언트 lint는 worktree에 node_modules가 없어 못 돌림
- [x] 평가 반복 실행 분류 (2026-12-07) — 한 번 실행마다 2~3문항이 오가 모델 비교를 손으로 다시 돌려 확인했다. run_eval `--repeat N`으로 문항마다 N번 돌려 항상 실패·가끔 통과·항상 통과로 나누고(EnvOpt 논문의 과제 분류), 결과 JSON `stability`에 통과 횟수·실패 사유 횟수를 남긴다. `--record`와는 같이 못 씀. 실제 Gemini 반복 실행은 아직 안 돌림
- [x] 평가 재생이 검색어 차이를 견디게 (2026-12-07) — tool 판단 모델이 실행마다 검색어를 다르게 써 재생 53문항 중 19문항이 '녹화 없음'으로 떨어져 비교가 안 됐다. 정확 일치가 없으면 같은 문항·같은 tool의 인자가 가장 겹치는 녹화를 쓰고(loose_replays로 남김), 그 tool 녹화가 없을 때만 실패. 고친 뒤 변경 전 코드 48/53(기록된 기준선과 같음), 제안 검사 후 45/53 — 갈린 7문항은 생성·날씨 등 무관한 유형이고 생성 7문항만 다시 돌리면 후 5/7·7/7, 전 7/7·6/7로 뒤집힌다(한 번 실행 편차 2~3문항). 채점 must_not_propose도 검사와 같은 정확 일치로 맞췄다('오사카 성'↔'스타벅스 오사카성공원점'은 다른 곳) — 같은 결과를 다시 채점하면 전 50/53·후 47/53. 대신 '이치란'↔'이치란 라멘 도톤보리점' 같은 지점명 재추천은 이제 채점이 못 잡는다
- [x] 챗봇 제안 내용 검사 (2026-12-07) — 추가·교체 제안이 형식만 맞으면 버튼이 돼, 이미 담긴 장소 재추천·없는 날짜·그 날에 없는 장소 삭제가 그대로 나갔다. tools/proposal_check가 일정과 대조해 어긋나면 error+hint를 돌리고 모델이 다음 단계에서 고친다(정상일 땐 LLM 호출 그대로, 시스템 지시 불변). 일부만 겹치면 빼고 제안, 지울 이름은 일정의 실제 이름으로. 재방문·옮기기는 allow_existing. 테스트 19개(pytest 228). 평가는 아래 항목 — 전 48/53·후 45/53(편차 범위), 검사가 되돌린 제안 1건은 모델이 고쳐 통과

- [x] 모바일 여행 요약을 모든 탭 위에 (2026-12-04) — 도시·날짜·'여행 설정'이 좌측 패널(모바일은 검색 탭) 안에만 있어 AI·일정·지도 탭에서 설정을 못 고쳤다. TripSummaryBar로 꺼내 모바일은 탭 위 한 줄(compact), 데스크톱은 좌측 패널 그대로. 모바일 AI 머리의 설정 아이콘은 겹쳐서 뺌
- [x] 자동생성 품질 — 먼 근교·중복·가짜 카페·저녁에 닫는 식당 (2026-12-04) — 사용자 시즈오카 일정 평가에서 나온 문제. 한 도시 여행은 도시 중심 30km 밖 결과를 받지 않고(프롬프트도 25km), 관광지끼리 100m 안이면 같은 곳으로 보고, 카페 자리는 구글 분류에 카페가 있어야 받는다(placeChecks). 정렬 뒤 점심·저녁 식당이 그 시간에 닫혀 있으면 예비 식당으로 바꿔 다시 정렬(closedMeals). 필수 방문은 검사 제외. 클라이언트 테스트 러너가 없어 node 스크립트로 확인, 실제 효과는 배포 후
- [x] 자동생성 502(응답 변환 ValidationError)·하루 14곳 (2026-12-04) — 한 도시 여행인데 LLM이 역(교통)을 넣으면 apply_to_days가 이동일로 보고 고르기를 건너뛰어 후보 14곳이 그대로 남았고, 후보의 빈 부가 값 하나로 응답 검증이 실패. 이동일은 day_cities로 계산(_move_dates, 괄호 제거 후 →·전날과 다름), 그 밖의 날은 교통 후보를 빼고 고름. reason·city null 허용, 이름 없는 후보 제거, 검증 실패 시 걸린 칸 로그. 공지 한 줄은 PR #24 merge 뒤
- [x] 12월 4일 공지 + 공지 작성 규칙 (2026-12-04) — 챗봇 이해력·[정렬]·대화 기록·식당 점심·속도별 장소 수·메뉴 바로가기·멈춤 안내·회원 탈퇴. 캡처 2장(대화 목록·정렬 카드, 로컬 mock). harness.md에 '사용자에게 보이는 변화는 같은 PR에 공지' 규칙. 마법사 알차게 안내를 8~9곳으로(상한 9와 맞춤)
- [x] 회원 탈퇴 (2026-12-04) — 마이페이지 맨 아래, 즉시·되돌릴 수 없음. 비밀번호 계정은 비밀번호, 소셜 전용은 '탈퇴' 입력으로 본인 확인(분당 5회). 순서: Mongo(챗봇 대화·채팅 메시지) → MySQL tb_user 삭제(FK CASCADE로 일정·게시글·댓글·리뷰·좋아요·소셜 연결) → 업로드 파일(우리 저장소만, 실패해도 탈퇴 완료). 게시글도 함께 삭제(익명화 아님) — 사용자 결정
- [x] 챗봇 대화 기록을 계정에 일정별로 — 대화 목록·새 대화 (2026-12-04) — 대화가 탭 sessionStorage에만 있어 일정 화면을 나가면 사라지고 ↻는 대화를 지웠다. Nest ai-conversation 모듈(Mongo ai_conversations, 본인만·일정당 30·메시지 100·일정 삭제 시 함께) + 클라이언트 useConversations(턴 끝에 저장, 들어오면 최근 대화, 다시 마운트 시 이어 쓰기)·ConversationMenu. 저장 전 새 일정·비로그인은 탭에만, 저장하면 올림. 헤더 아이콘 버튼 32px(44px 미달)은 기존과 같아 후속으로
- [x] 챗봇이 화면 기능을 버튼으로 — 첫 동작 '동선 정렬' (2026-12-04) — '2일차 경로 복잡해 정리해줘'에 챗봇이 순서 바꾸는 수단이 없어 교체·재생성으로 엇나감. 요청마다 tool을 늘리지 않으려고 propose_app_action 하나(APP_ACTIONS: sort_day) + client appActions.ts 목록으로, [정렬]은 일정 패널 정렬과 같은 sortDay(date). 제안 수집은 proposal_type 기준(agent_service에서 tool 이름 목록 제거). 평가 route 4/4, 전체 48/53
- [x] 챗봇 질문 해석 개선 — tool 판단 모델·날짜별 도시 형식·검색 규칙 (2026-12-04) — 평가 49문항 33/49 → 47/49. tool 판단을 2.5-flash-lite → 3.5-flash-lite(thinking_level low, temperature 제거), generate_full_itinerary의 day_cities를 [{date, city}] 목록으로(키 자유 객체는 Gemini 3이 {}·{"FF":"value"}로 망가뜨림, 날짜 형식 검사 추가), 시스템 지시에 검색 먼저·1~2번·질문 해석 규칙. 턴당 추정 비용 $0.012 → $0.017. 운영 체감은 배포 후 확인
- [x] 챗봇 질문 해석 유연성 평가 문항 19개 (2026-12-04) — 운영 대화를 보지 않는 합성 문항(flex_*): 반말·오타, '거기'·'그거 말고', 한 문장 두 요청, 정정, 짧은 수락·거절, 잡담, 스타일이 단순 질문을 추천으로 바꾸는지. travel_style 문항 필드 지원. 실행은 GEMINI_API_KEY 필요(아직 안 돌림) — 기준선 후 tool 판단 모델 비교
- [x] 챗봇 질문에 여행 스타일을 붙이지 않기 (2026-12-04) — 클라이언트가 모든 질문 앞에 [여행 스타일: …]을 붙여 '날씨 어때?'도 추천 요청처럼 읽히고 키워드 미리 실행이 맛집 검색을 시작했다. travel_style로 따로 보내고(Nest DTO·ChatRequest) ai-server는 사용자 컨텍스트에만 싣는다(시스템 지시 불변)
- [x] 알차게 생성이 정류장 포함 15~20줄이 되던 문제 (2026-12-04) — day_selector가 모든 속도에 상한 10곳이라 알차게면 10곳을 다 담고, 화면이 대중교통 구간마다 정류장을 더 끼움. 속도별 상한(여유 6·보통 8·알차게 9)과 대중교통 고정 시간 10→20분(정류장까지 걷기 포함)
- [x] 자동생성 점심에 시장이 들어가던 문제 (2026-12-04) — 정렬 AI가 이름·구글 types만 봐서 food가 붙은 시장이 식당처럼 보였다. 클라이언트가 이미 보내던 생성 종류(category)를 ai-server Place가 무시했음 → 받아서 정렬 프롬프트에 싣고(긴 값은 줄임, 거부 안 함) 3번 규칙에 '식당'이 점심·저녁 우선, 시장은 식사 자리 아님. 효과는 배포 후 확인
- [x] 챗봇이 실패를 알리지 않고 멈추던 문제 (2026-12-04) — Nest 중계가 SSE 헤더를 먼저 보내(flushHeaders) headersSent가 항상 true라, ai-server가 422·429로 거절하면 오류 이벤트 없이 빈 스트림이 닫혀 화면은 답 없이 멈춤(배포 직후 재시작 때도 같은 모습). writableEnded 기준으로 오류를 항상 보내고, 클라이언트는 끝 신호(done·error) 없이 끝나면 실패 안내. ai-proxy 첫 테스트 3개(변이 확인)
- [x] 챗봇 /api/chat/stream 422 (2026-12-03 운영) — 자동생성 3분 뒤 발생. 유력 원인: '알차게' 10곳+하차역으로 하루 장소가 ChatDayPlan.places 상한(20)을 넘음 → 거부 대신 앞쪽 20곳만 받게 함. 422 때 '필드:규칙' 로그도 추가(입력값 제외) — 배포 후 다시 나면 그 줄로 확인
- [x] 생성 프롬프트 '많이' 키워드 충돌 수정 (2026-12-03) — 5~6곳 규칙의 '많이 안 걷게'가 9~10곳 키워드 '많이'에 걸릴 수 있어 9~10곳 키워드를 '많이 보고 싶게'로 좁히고, 부정과 함께 쓰인 '많이'는 느린 쪽이라고 명시
- [x] 하루 장소 수 재설계 (2026-12-03) — LLM은 후보 12~14곳(score·stay_min·대략 좌표), ai-server `day_selector`가 시간 예산(여행 속도 relaxed·normal·packed)으로 골라 places + reserves로 응답, 클라이언트는 고른 장소만 resolve하고 실패·중복 자리는 같은 종류 예비로 메움. 반나절·귀국일·이동일·교통 거점 있는 날은 고르지 않음. 마법사 3단계에 속도 선택(스토어 `travelPace`, tripConfig와 분리). trim_to_budget은 클라이언트 중복 구현이 필요해 제외. resolve 요금 주석 정정(Text Search Pro)
  - [ ] resolve 캐시 연장 — 이름·주소까지 담겨 Google 약관 확인 전엔 24시간 유지. 늘리려면 place_id·좌표만 따로 오래 두는 방식 검토
  - [ ] 챗봇 생성 제안(GenerateAction)에도 속도를 실을지 — 지금은 마법사에서 고른 값만 씀
- [x] 여행 스타일과 하루 장소 수 분리 (2026-12-03) — 생성 프롬프트 1번이 style 글자 속 단어로 장소 수를 정해 '자연·힐링 위주'는 '힐링' 때문에 5~6곳, '액티비티·체험 위주'는 '체험' 때문에 9~10곳이 됨(시즈오카 하루 5·5·6곳의 원인). 기본 7~8곳, 속도를 직접 말한 표현(여유롭게·알차게 등)만 장소 수를 바꾸고 "○○ 위주"는 카테고리 비중만(6번에 자연·체험 추가). pytest 156 통과, 품질은 배포 후 확인
- [x] 챗봇 생성에서 여러 스타일이 하나로 줄던 문제 (2026-12-03) — 챗봇이 생성 제안 때 style을 AI가 하나만 골라 넣고, 클라이언트가 generate.style ?? travelStyle로 그 값을 대신 써서 마법사에서 고른 여러 스타일이 사라짐. mergeStyles로 합치고 중복 제거(500자 상한). 마법사 경로는 원래 전부 넘어감(mock 서버 요청 본문으로 확인)
- [x] 메인 첫 버튼도 일정 화면으로 + 새 일정 진입점 정리 (2026-12-03) — 헤더 '여행 계획'·메인 '지금 일정 만들기'를 NewPlanLink 하나로. 다른 화면에서는 그냥 /plan(일정 레이아웃이 나갈 때 이미 비움), 일정 화면 안에서는 저장 안 한 변경이 있으면 이탈 확인, 없으면 스토어·대화를 비우고 /plan을 다시 연다(마법사 상태가 페이지 컴포넌트에 있어 같은 페이지 이동으론 처음으로 안 돌아감). 쓰지 않게 된 CitySearchModal 삭제. 이탈 확인에서 나가기를 누르면 메인으로 간다(기존 동작)
- [x] 헤더 '여행 계획'을 일정 화면 링크로 (2026-12-03) — 메뉴가 도시 검색 창을 띄워 /plan?q=도시로 보내던 것을 /plan 링크로 바꿈. 일정 화면 첫 단계가 이미 도시(여러 개) 고르기라, 그 창에서 고른 도시가 첫 단계의 여러 도시를 덮어써 마지막 하나만 남던 문제. 운영에서 첫 단계 칩·검색 다중 선택 자체는 정상 확인
- [x] 사용자 피드백 2건 (2026-12-03) — ①저장 후 마이페이지로 가지 않고 편집 화면 유지(markSaved로 다음 저장은 PUT, 주소는 history.replaceState로 ?edit=, 저장 뒤 바뀐 게 없으면 이탈 경고 생략) ②장소 메모 입력창 밖을 누르면 자동 저장(Esc·취소만 미저장)
- [x] 모바일 피드백 2건 + 업데이트 공지 (2026-12-03) — 마이페이지 일정 카드를 제목/기간·도시·장소 3칸/버튼 3칸으로 고루 배치, 모바일 메뉴 계정 줄을 '마이페이지' 링크로. 12월 업데이트 공지 작성(lib/notices.ts), 메인 맨 위에 '새 소식' 한 줄(30일 지나면 숨김)
- [x] 공지사항에 화면 캡처 이미지 (2026-12-03) — Notice.images(실제 화면 캡처, public/notices/2026-12/*.webp 3장: 여러 도시·날짜별 도시·스타일 여러 개). 공지 페이지는 넓은 화면 3칸, 좁은 화면 옆으로 넘기기. 캡처는 로컬 Chrome headless + DevTools 프로토콜(설치 없음)
- [x] 다크/라이트 기기 설정 따르기 (2026-12-03) — 직접 고르기 전엔 prefers-color-scheme, 바뀌면 바로 따라감. 기기와 같은 쪽으로 토글하면 다시 기기 설정을 따름. head 인라인 스크립트로 첫 화면 전에 적용(흰 화면 번쩍임 제거)
- [x] 수정 화면에서 검색이 안 됨 (2026-12-03) — 운영 로그인 상태로 재현: 검색 자체는 되지만 수정 화면은 입력창이 비어 있어 검색 버튼을 눌러도 아무 일 없음(새 일정은 도시 이름이 미리 채워짐). 저장된 일정의 도시를 불러오면 빈 입력창에 채우게 수정
- [x] 여러 도시 여행 + 스타일 다중 선택 (2026-12-03) — 여행 설정 1단계에 도시 여러 개(최대 5), 날짜 단계에서 날짜별 도시(기본은 방문 순서로 나눔) → dayCities·tripCities로 챗봇 생성에 그대로 전달. Day 탭을 바꾸면 그날 도시로 지도 이동(로컬 지도 키가 없어 이동은 미확인). 스타일은 여러 개 골라 ', '로 이어 보냄
- [x] UX 점검 남은 4건 (2026-12-03) — ①'AI로 채우기'를 챗봇 생성으로 일원화(useAutoFill·CityInputModal 삭제, 예산 budget_krw를 챗봇 경로에도 전달 — 마법사 예산이 무시되던 버그, 수정 모드도 저장된 도시 이름을 챗봇에 넘김) ②장소 카드 삭제·메모는 호버·포커스 때만(터치 기기는 항상) ③마법사 4단계를 요약 목록→항목별 펼치기로 ④Day 탭 선택은 파란색, 일자 색은 점. 축소된 것: 날짜별 도시 직접 입력 창 — 다도시는 챗봇 대화로
- [x] 편집 화면 중복 입구 정리 (2026-12-03) — 좌측 날짜 버튼 2개를 요약 줄('12월 10일–13일 · 3박 4일', 누르면 설정 창 날짜 단계)로 합치고, 일정 패널 교통 아이콘은 설정 창 교통 단계를 열게(TripSetupModal 삭제). 남은 것: AI 입구 3곳, 장소 카드 삭제·메모 상시 노출, 4단계 무거움, Day 탭 색 규칙
- [x] 모바일 AI 탭에 여행 설정 버튼 (2026-12-03) — 1024px 미만은 '여행 설정'이 검색 탭에만 있어 생성 후 보이는 AI 탭에서 못 찾았음. 마법사·설정 창은 344·375·768·884px에서 가로 넘침·잘림 없음 확인
- [x] 저장 후 이동 선택 창 (2026-12-03) — 저장하면 '이어서 편집할까요?' 창: [계속 편집]은 그대로 남고(다음 저장은 수정), [마이페이지로]는 이탈 확인 없이 이동
- [x] 새 일정 4단계 마법사 (2026-12-03) — 어디로→언제→어떤 여행(건너뛰기)→교통·숙소·예산(건너뛰기)→[AI로 일정 만들기]/[직접 만들기]. 같은 마법사를 일정 화면 '여행 설정' 창으로 다시 열어 모든 선택을 고친다. 스타일은 스토어로 이동, 날짜 고른 뒤 교통 모달 자동 팝업 제거, 교통 폼은 교통편·숙소·예산 3탭으로 분리(모달·마법사 공용), 도시 자동완성 훅 분리. 달력 마지막 날 누락(UTC 파싱) 수정
- [x] 자동생성 품질 4건 (2026-12-03) — ①같은 장소 중복: 생성·AI로 채우기가 일정 전체 place_id로 거름 ②도시 자체('시즈오카시')·회사('(株)…')·③숙소: Nest resolve-filter로 거름(명소 겸하면 통과, 숙소는 생성 카테고리일 때만, 캐시 키 v2) ④도보 두 구간 사이 정류장: 정렬이 '도보'로 정한 회색지대 구간엔 하차역 안 넣음. 남은 점: 챗봇이 제안한 호텔(카테고리 '관광지')도 걸러짐 — 숙소는 여행 설정 칸으로



- [x] 챗봇 답변 추론 low (2026-12-03) — 3.8-flash 기본 추론이 tool 없는 질문에도 첫 글자까지 13초·출력 3,700토큰. agent_reply_thinking_level=low로 지연·출력 비용 축소. 배포 후 턴 기록 llm ms·tokens out으로 확인
- [x] 챗봇 두 번째 질문부터 422 (2026-12-03) — 답변이 1,000자를 넘자 history 상한(ChatHistory.text 1000)에 걸려 요청 전체 거부. ai-server는 잘라서 받고(clip), 클라이언트도 기록 1,000자·질문 500자로 맞춰 보냄. Nest DTO는 history 안쪽을 검사하지 않음(@ValidateNested 없음)
- [x] 일정 화면 정렬 버튼에 하차역 넣기 (2026-12-03) — 챗봇 생성·AI로 채우기와 달리 정렬만 하던 useDaySort에 insertTransitStops 추가, 자동 역은 autoTransit 표시로 재정렬 때 빼고 새로 넣음, 바로 앞과 같은 역은 넣지 않음
- [x] 챗봇 입력창 폰트 불일치 (2026-12-03) — 원인은 Pretendard 글자 범위별 조각(92개): 새 글자마다 조각을 받는 동안 기본 글꼴로 보임(운영에서 입력 시 조각 11→19개 확인). 자주 쓰는 한글 2,350자 서브셋(굵기별 약 270KB)으로 교체, 입력 중 추가 다운로드 없음 확인
- [ ] 불러온 일정의 역은 autoTransit 표시가 없어 재정렬 반복 시 역이 쌓일 수 있음 — 불러올 때 types로 역 표시 복원 검토
- [x] 일정 품질·지연 개선 4종 (2026-12-03) — ①영업시간 Nest 7일 캐시(POST /place-search/opening-hours, Place Details Enterprise 과금을 사용자·세션 반복에서 장소당 7일 1회로) + 클라이언트 전환 ②정렬 시간대↔영업시간 코드 검사, 위반 시 한 번 재정렬(원본보다 나을 때만) ③챗봇 조회 tool 미리 실행(날씨·식당/카페 검색, 인자 같을 때만, prefetch_hit/miss flag) ④회귀 평가 세트 ai-server/evals(30문항, record/replay, 결정적 채점). 실제 효과는 배포 후 확인
- [x] 평가 세트 첫 녹화 (2026-12-04) — 49문항 기준선 녹화(evals/recordings), 운영 Nest로 장소 검색

- [x] 하네스에 Skill-Venus 원리 적용 (2026-12-03) — rules/common/troubleshoot.md 증상 색인(실제 오류 문자열 → 원인 → 볼 절, 장애 40여 건), 막히면 그 순간 grep(harness), rules 추가 시 색인 행도(gc). 실제로 쓴 규칙은 커밋 트레일러 Rules-Used·로그 rules_used·append_log --rules로 기록 → 몇 주 뒤 git log로 집계해 규칙 정리 근거
- [x] 챗봇 첫 응답 지연·입력 토큰 줄이기 (2026-12-03) — 옛 대화 요약 4턴 단위 캐시(매 턴 재요약 2초 제거), 후속 질문을 답변 스트리밍과 동시에, 답변 모델엔 tool 왕복 대신 결과 텍스트(tool 정의 6.4천 자 제외·서명 의존 제거), 요약을 시스템 지시 밖으로(앞부분 캐시). test_agent_flow 11개. 효과는 배포 후 턴 기록 llm ms·cached로 확인
- [x] Gemini 모델 명시 교체 (2026-12-03) — 2.5-flash 5곳·보정 → 3.5-flash-lite(단가 동일), 답변 2.5-pro → 3.8-flash(입력이 출력의 10배 넘을 때만 비쌈, 1월부터 정가), tool 판단 2.5-flash-lite 유지(가장 쌈·종료 일정 없음). 모델명 config.llm_light_model로 모음, Gemini 3 temperature 제거, thinking_budget → thinking_level low
- [ ] 1월 정가 전 답변 모델 비용 확인 — 턴 기록 모델별 토큰으로 3.8-flash vs 3.5-flash-lite 비교

- [x] 정렬된 날 목록이 번호 순서대로 안 보이던 문제 (2026-12-03) — 5월에 넣은 자동생성 카테고리 묶음이, 지금은 자동생성이 정렬까지 마치는데도 적용돼 1·4·2·11처럼 뒤섞임. 시간대가 붙은 날은 묶지 않고 동선 순서대로

- [x] 챗봇 400 수정 (2026-12-03) — tool 호출 후 "Function call is missing a thought_signature"(Gemini 3). langchain-google-genai 2.1.12→4.0.0(서명 보존·Gemini 3 임시 서명), 응답 글자는 .text로(4.x는 content가 블록 목록일 수 있음). 운영 env의 AGENT_*_MODEL이 Gemini 3인지 확인 필요
- [x] 챗봇 400 재발 수정 (2026-12-03) — 원인은 Gemini 3가 아니라 2026-12-01부터 2.5-pro·2.5-flash를 Gemini 3.x로 대신 처리하는 것. 4.0.0은 Gemini 3 이름에만 임시 서명 → 4.5.4(+langchain-core 1.8.5)로 올려 2.5에도 skip_thought_signature_validator. 회귀 테스트 test_gemini_signature
- [ ] 운영 Railway fastApi에 NEST_URL 추가(없어서 턴 기록·장소 검색 tool이 localhost로 감) · GEMINI_API_KEY·INTERNAL_SECRET 교체(스크린샷으로 채팅에 노출)

- [x] 브랜치 이름 규칙 (2026-12-03) — git-workflow.md에 <type>/<영문-kebab-요약>, worktree 자동 브랜치는 첫 push 전에 git branch -m으로 변경

- [x] 파일 500줄 상한 규칙 (2026-12-03) — rules/common/typescript.md·ai-server/python.md에 500줄(빈 줄·주석 제외, 테스트 예외), client·server eslint max-lines를 경고로. 현재 초과: CityHubClient 722 · CommunityDetailClient 602 · PlanContainer 602 · useChatMessages 529 · ai-server agent_service 약 520 (server는 없음)
- [x] 500줄 초과 파일 5개 나누기 (2026-12-03) — 동작 변화 없는 분리. CityHubClient 722→288 · CommunityDetailClient 602→308 · PlanContainer 602→212 · useChatMessages 529→336 · agent_service 520→259(agent_prompt·agent_reply). eslint max-lines를 error로. tsc·lint·build·pytest 58 통과, code-reviewer 통과. 브라우저 확인은 안 함
- [ ] 분리 중 발견한 기존 문제 — 글쓰기 미리보기 URL.createObjectURL 미해제(메모리), 삭제 안내 setTimeout 언마운트 미정리, DayPlaceList 슬롯 계산 O(n²)·indexOf(같은 장소 중복 시), max_steps done 이벤트에 follow_ups 없음, OUTLIER_NN_KM 이중 정의, usePlanStore dateSet 미사용

- [x] 서브에이전트 정의 갱신 (2026-12-03) — code-reviewer: 체크리스트 복사본을 없애고 변경 경로별로 읽을 rules 표로 교체(rules가 바뀌어도 어긋나지 않게), 새 파일(git status)까지 검토, 테스트 누락을 must-fix로. crud-builder: 질문 대신 메인 세션이 넘긴 입력으로만 시작(빠지면 돌아옴), 마이그레이션 SQL·database.md·서비스 테스트 추가, CI와 같은 eslint·build·test로 검증

- [x] 보안 정비 (2026-12-02) — npm audit fix(server critical 3→0, client critical 1→0, 메이저 업그레이드 필요분 nodemailer·typeorm·next16·socket.io-client는 보류) · Nest helmet(CSP 끔·CORP cross-origin) · Next 공통 보안 헤더(X-Frame-Options·nosniff·Referrer-Policy·Permissions-Policy). CSP는 미적용 — 지도·인라인 스크립트·이미지 허용 목록 정리 후 별도 작업
- [x] 일정 편집 개선 4종 (2026-12-02) — ①내보내기 메뉴가 모바일에서 화면 밖으로 잘리던 것 → 좁은 화면은 하단 시트 ②달력 좌우 스와이프로 월(날짜 그리드)·연도(월 선택 그리드) 넘김 ③같은 장소 중복 추가(사용자 직접 추가만, AI 경로는 기존대로 막음) — 화면 전용 uid(placeKey)로 드래그·삭제 구분, /ai/sort는 중복 place_id에 접미사를 붙여 보내고 원본으로 되돌림 ④장소 메모 — tb_day_plan.memo VARCHAR(200)(document/migration_day_plan_memo.sql, **배포 전 실행 필요**), 카드에서 인라인 편집, 작성자만 보임(공개 일정·게시글·복제에선 withoutMemos), .ics 설명에 포함. jest +5
- [x] 정렬 버그 + 사이트 기능 4종 (2026-12-02) — 공개 일정 '장소 많은순'·커뮤니티 '인기순' 500(TypeORM 조인+take+서브쿼리 정렬, MariaDB로 재현→두 단계 조회), 인기 도시 한 장씩 넘김+정지/이전/다음, 공유 링크 미리보기(일정 OG 이미지·게시글 메타, /community/:id/meta), 영업시간 충돌 경고, 하루 과밀 경고, 내보내기(.ics·이미지)·PWA 오프라인(공개 일정만)
- [x] 백엔드 실무 점검 반영 (2026-12-02) — 도시 planCount 실제 집계(컬럼은 항상 0이었음, MariaDB로 확인), 소셜 로그인 토큰 → 1회용 교환 코드(GETDEL), /api/health(생존, Railway 헬스체크)·/api/health/ready(DB·Redis), Swagger /api/docs(운영은 SWAGGER_ENABLED), 테스트 +7
- [x] 메인 보강 + 도시 사진 정확도 (2026-12-02) — 인기 도시 천천히 흐르는 띠(AutoRail), 메인 '다른 여행자의 공개 일정' 섹션, 넓은 화면 스크롤 설명(HowItWorksScroll), Pexels 영문 이름 검색+alt 매칭, 관리자 '도시 사진' 다시 받기 화면·API, 테스트 12개
- [x] 전체 디자인 개편 — 여행 에디토리얼 (2026-12-01) — 메인(사진+일정 모형 첫 화면, 가로 스크롤 도시, 게시글·FAQ 2단 줄 목록, 얇은 환율 표, 실패 시 숨김), 공용 CityPhotoCard·getCities·CategoryIcon, 일정 편집(달력 먼저 펼침·빈 상태 안내·불필요 버튼 숨김·챗봇 인사 사실대로·이모지→아이콘), 여행지·커뮤니티·도시(날씨 실패 시 다시 시도)·일정 보기(Day 칩 대비·장소 카드 button·좁은 화면 헤더)·로그인/가입(카드 로고 중복 제거), border 기본색 currentColor 버그, 죽은 LOCAL_IMAGES 제거
- [x] 디자인 스킬 푸시(6커밋) 점검 (2026-12-01) — 빌드·tsc·lint·모달 포커스(Tab 가둠·Esc·포커스 복귀)·Pretendard 적용 확인, 커뮤니티 선택 칩 대비·뒤로 가기 버튼 이름·도시 카드 제목 단계·목적지 카드 정렬 보완
- [ ] 챗봇 제안 수락 여부 기록 — agent_traces에 '버튼을 눌렀는지' 추가 (MMMem식 경험 메모리·수락률 지표의 전제)
- [ ] (기록 1~2주 후) agent_traces 분석 — ToolSmith 2단계(실패 원인 분류) + 챗봇 Pro 입력 축소(도구 결과 텍스트화·tool 스키마 제거) 전후 토큰 비교
- [x] 회원 탈퇴 기능 — 현재는 처리방침·FAQ에 '문의하기로 요청'으로 안내 중 → 2026-12-04 PR #24로 마이페이지 탈퇴 추가. 처리방침·FAQ·문의 문구 갱신은 아래 다음 할 일 A
- [ ] 운영 문의 이메일·개인정보 책임자 표기 — 현재 문의 창구는 GitHub Issues
- [x] 디자인 개선 (2026-12-01) — ①본문에 Arial이 적용되던 문제를 고쳐 Pretendard(글자 범위별 파일, 직접 제공) 적용, 분홍색(리뷰 하트 제외)·로고 그라데이션·막연한 문구 정리 ②모든 모달을 ModalOverlay로 통합(dialog 이름·Esc·포커스 이동/가두기/복귀, 안쪽 팝업부터 닫힘), 움직임 줄이기 누락분, placeholder 대비 ③transition-all 제거(transition-colors·surface·press), 눌림 0.97, 퇴장 200ms. Impeccable 6건→0건, 56개 화면 조합에서 글꼴·가로 넘침 확인
- [x] 글자 선택 방지 (2026-12-01) — body user-select:none이 기본, 입력창과 복사할 글(게시글·댓글·채팅·AI 답변·장소 정보·이메일·안내 문서·관리자)은 select-text로 허용
- [ ] client npm audit 21건(치명 2·높음 12·보통 7, 2026-12-01 설치 때 표시) — 원인 패키지와 실제 영향 확인 후 업데이트
- [ ] PreToolUse 훅 오탐 — git pull --ff-only를 force push로, rm 임시 파일과 client 경로가 함께 있는 명령을 소스 삭제로 판단
- [x] 디자인 스킬 3종 추가 (2026-12-01) — planit-modern-design(최신 모더니즘 조사 기반 자체 기준, 근거·한계는 references/research-2026-12.md)·impeccable 4.12.1(점검, 자동 훅 미사용, 텔레메트리 끔)·emil-design-eng(움직임). 클라우드 세션에서도 쓰도록 프로젝트에 포함, .gitattributes로 런처 줄바꿈 고정, harness 라우팅 추가
- [x] 접근성 점검·수정 (2026-12-01) — Impeccable audit 기준 + axe-core로 11개 페이지 점검(13/20). 보조 글자 대비 토큰(/50→/65, 다크 /30→/55, gray-400→500, 다크 주요 버튼 #2563EB, 푸터), 아이콘 버튼 aria-label, 모바일 메뉴 inert·navigation, main 랜드마크를 (main) 레이아웃 한 곳으로, 일정 페이지 sr-only h1, 푸터 h4→h2, 동작 줄이기(prefers-reduced-motion), 비밀번호 보기 터치영역 40px, img lazy — axe 위반 540+→19(남은 건 네이버 브랜드 버튼·목업 데이터 영향)
- [x] 메인 안내 섹션·첫 화면 모형을 실제 동작에 맞춤 (2026-12-01) — 출발 시각·노선명 등 없는 기능 제거, '일정추가'·Day 탭·시간대 배지·'다음까지' 이동 줄·챗봇 'N개 추가' 카드로 교체
- [x] 전체 디자인 정리 — tasteskill 기준 (2026-12-01) — 첫 화면을 '도시와 날짜만 고르면 동선까지 짜주는 여행 일정 플래너' + 실제 일정 화면 모형(PlanPreview)으로 교체, '일정은 이렇게 만들어져요' 3단계 섹션 추가, 스크롤 페이드인(FadeIn) 제거, 영어 소제목 제거(메인·여행지·안내 페이지), 버튼 스타일 단일화(buttonStyles.buttonClass), 사진 호버 확대 1.03, 빈 섹션 숨김, 푸터 서명 문구 제거
- [x] 일정 보기 화면 높이 맞춤 (2026-12-01) — 마이페이지 일정 보기·공개 일정 보기의 지도·목록을 480px 고정 → 데스크톱에서 화면 높이(100dvh-14rem, 최소 520px)를 채우게, 목록은 남은 높이에서 스크롤
- [x] 일정(Plan) 도메인 모델 (2026-12-01) — DDD는 규칙이 몰린 일정에만 적용. plan/domain: TripPeriod(시작≤종료, 최대 30일)·Itinerary(기간 밖 날짜·좌표 쌍/범위·장소 ID 길이 거부, 날짜별 순서 0..n-1 재부여, 텍스트 DB 길이로 자름, 하루 50·전체 500곳 상한)·copiedPlanName(복제 제목 45자 초과 500 버그 수정). 위반은 DomainRuleError → 400, 검증은 쓰기·외부 조회보다 먼저. save·update·clone의 DayPlan 생성 중복 제거. jest +15(변이 테스트로 기간 검증 확인)
- [x] 설계 원칙 정비 (2026-11-30) — ①일정 저장의 새 도시 외부 조회(Pexels·geocode)를 트랜잭션 밖으로(prepareNewCity, 트랜잭션 안은 DB 작업만) ②챗봇 tool 계약 ToolSpec(schema·execute·label·summarize) — 각 tool 모듈이 TOOL export, agent_service의 tool별 요약 분기 제거(OCP) ③슬롯 앞뒤 배치 규칙을 utils/slotLayout.arrangeWithSlots 하나로(5곳 복사 제거, 기존 로직과 2만 건 무작위 비교 일치), /ai/sort 호출을 utils/aiSort로, PlanContainer의 정렬·AI로 채우기를 hooks/useDaySort·useAutoFill로 분리(785→600줄). jest +1, pytest +15
- [x] 자동정렬 재설계 (2026-11-28) — 이동수단을 AI 추정 → 실제 데이터(거리 ≤0.8km 도보 / 0.8~2.5km 실제 도보시간 15분 / 그 이상 도착지 근처 역 종류, 못 정한 구간만 AI 폴백, transit_service.infer_transit_modes), AI 시간대는 유지하고 같은 시간대 안 순서만 거리 보정(route_refine, 0.3km 이상 단축 시만), walk-distance Redis 7일 캐시, 하차역 넣기를 utils/transitStops.ts로 분리해 챗봇 생성·AI로 채우기 공유, AI로 채우기 resolve 병렬·날짜 3개씩 동시. pytest +7
- [x] 챗봇 턴 기록 (2026-11-28) — agent_trace.py: 질문·tool 궤적·실패 신호·모델별 토큰(캐시 적중 포함)을 Nest POST /api/internal/agent-traces(InternalGuard) → MongoDB agenttraces(30일 TTL). ToolSmith 1단계 + 토큰 계측 재료. AppThrottlerGuard로 검증된 내부 호출은 전역 rate limit 제외
- [x] rate limit 실제 사용자 IP 기준 (2026-11-28) — Nest trust proxy 1(Railway 프록시 뒤 전 사용자 한 버킷), ai-server는 Nest가 넘기는 X-Client-IP로 제한(아래 2026-05-18 리뷰 #3 해결)
- [x] 도시 추가 API 관리자 전용 + 직접 입력 도시 좌표 geocode (2026-11-28) — POST /city RolesGuard(Admin). 일정 저장 시 새 도시 좌표를 지도 중심 대신 '도시명, 국가' geocode로(시즈오카가 도쿄 좌표로 저장되던 원인), DB 시즈오카 좌표는 수동 수정 완료
- [x] 푸터 안내 페이지 (2026-11-28) — /privacy /terms /faq /notice /contact(InfoPage 공용 레이아웃), 회원가입 동의 문구, 푸터 '#' 링크·앵커(/#popular) 수정
- [x] 장소 검색 개선 (2026-11-28) — 입력어 그대로 1회 검색(지도 근처 locationBias)을 관련도순 맨 앞, 주변 카테고리는 찾은 장소 20km 내, 카테고리 칩은 직전 검색어 유지(categoryTrigger), 같은 검색어 재검색(searchRequestId), 검색 버튼 form submit + 키보드 닫기
- [x] 모바일·폴더블 대응 (2026-11-28) — 일정 3패널 전환 md→lg(1024), 헤더도 lg, 패널 min-w-280, (plan) 레이아웃 h-screen→h-dvh, 드래그 MouseSensor+TouchSensor(카드 길게 눌러 드래그), 일정 페이지 모달 5종 ModalOverlay(body 포탈+fixed), 한글 IME Enter 중복 실행 isComposing 가드

- [x] Redis 도입 단계 2~4 — Places 캐시 3종(cityCoordCache는 TTL·상한 없이 무제한 증가하던 상태) · Throttler 저장소 · Socket.IO pub/sub 어댑터를 Redis로 이전. CacheStore는 장애를 삼켜 원본 API 호출(인증과 반대), 테스트 147개

- [x] Redis 도입 단계 1 — 인증코드·소셜 연동 코드를 프로세스 메모리 Map → Redis 이전(CodeStore 추상화), KEEPTTL로 인증 성공 시 만료 무한연장 차단, 관련 메서드 async 전환. 테스트 142개 통과 (다음: 단계 2 Places 캐시)

- [x] 관리자 페이지 UI 재설계 — (admin) 레이아웃 사이드바 도입(AdminSidebar 신규, 미처리 신고 배지), AdminGate를 레이아웃으로 승격(탭 전환 스켈레톤 깜빡임 제거), 대시보드·목록을 운영 콘솔 톤으로 전환(회원·신고 md+ 테이블 + 모바일 카드 폴백)

- [x] 헤더 관리자 메뉴 — useIsAdmin 훅(React Query 캐시)으로 관리자에게만 링크 노출, AdminGate 중복 로직 통합

- [x] 관리자 페이지 아이콘 lucide-react 교체 — 이모지·텍스트 화살표 제거, 상태 배지에 아이콘 병행(텍스트 유지)

- [x] 관리자 통계 + 회원 관리 — 대시보드 지표·30일 가입추이·인기도시 TOP5, 회원 목록·검색·정지(suspended_until, sign() 단일 관문으로 일반·소셜 공통 차단), 테스트 8개

- [x] 신고 처리 관리자 페이지 — tb_report에 review_num·처리상태 추가(리뷰 신고 신설), 소프트 삭제(deleted_at) 전환, 신고 목록·처리 API + (admin) 화면, 동시 처리 레이스 방지(pessimistic_write), 테스트 16개

- [x] 관리자 권한 기반 + 감사 로그 — tb_user.role + RolesGuard(DB 조회로 권한 강등 즉시 반영), tb_admin_log + AdminLogInterceptor(변경 액션 성공 시 자동 기록), 테스트 11개 (다음: tb_report + 신고 API)

- [x] 테스트 가이드 문서화 + auth·DTO 테스트 확장 — testing.md 3분할(common 판단기준/jest/pytest), harness 표준흐름에 테스트 단계 편입, auth.service 36개·SavePlanDto 17개 추가 (커버리지 26.9%→41.1%, auth 0%→95.8%)
- [x] 핵심 로직 테스트 + GitHub Actions CI 구축 — plan 22개·community 23개·ai-server sort 가드레일 17개 추가(총 85개), paths-filter로 변경 서비스만 CI 실행, conftest 외부 네트워크 차단으로 모킹 누락 시 실제 API 호출 방지
- [x] 테스트 실행 환경 복구 — ai-server pytest 의존성·conftest 추가로 .env 없는 환경(CI)에서 실행 가능하게 수정, python.md에 테스트 규칙 명문화 (server jest 8개·ai-server pytest 15개 통과)
- [x] README·메인 FAQ 최신화 — FAQ가 출시 완료된 기능(로그인·저장·공유·모바일)을 '예정'으로 안내하던 stale 내용 전면 재작성(5→8문항), README에 반응형·WebSocket 게이트웨이 항목 추가

- [x] CLAUDE.md GC 정리 — 74→61줄(Workflow를 harness.md로 분리), railway·harness 누락 등 stale 수정
- [x] 오케스트레이터에 GC 발동 타이밍 명시 (작업 사이클 종료 시에만 gc.md 발동)
- [x] 하네스 3요소 재설계 — agent(code-reviewer·crud-builder)·skill(session-log)·orchestrator 도입
- [x] 하네스 엔지니어링 3단계 세션 관리 구조 추가
- [x] 도시 find-or-create — DB에 없는 도시를 계획 저장 시 자동 등록
- [x] 트랜잭션 rules 추가 (`transaction.md`)
- [x] 저장 버튼 클릭 시 비로그인 안내 모달 + 로그인 페이지 이동
- [x] 도시 검색 모달 z-index 버그 수정 (createPortal + 글래스모피즘 배경)
- [x] 메인에서 도시 검색 후 plan 진입 시 PlanContainer 초기화 안 되는 버그 수정
- [x] 직접 입력 도시 좌표 0,0으로 저장되는 버그 수정 (MapHandler idle 리스너)
- [x] PopularCities 더보기 버튼 + /cities 전체 여행지 페이지 (지역 필터 포함)
- [x] 커뮤니티 페이지 — 목록(/community) + 상세(/community/[id]), 좋아요·댓글·대댓글 포함
- [x] 도시별 커뮤니티 허브 — /city/[cityNum] (날씨·관광지 사이드바 + 도시 커뮤니티 게시글)
- [x] 커뮤니티 목록 데스크탑 리디자인 — max-w-7xl, 도시 카드 그리드, 2열 게시글
- [x] 커뮤니티 목록 N+1 성능 개선 — loadRelationCountAndMap으로 좋아요 수 1쿼리 집계
- [x] 커뮤니티 페이지 초기 로딩 개선 — page.tsx SSR로 데이터 미리 채움, 도시 카드 next/image 전환
- [x] 채팅 기능 구현 — NestJS Socket.IO + MongoDB(메시지) + MySQL(채팅방 메타), 도시별 채팅방 목록/생성/입장/채팅 UI
- [x] 헤더 메뉴 센터 고정 + 메뉴 링크 실제 페이지로 이동
- [x] Railway 배포 규칙 + 설정 파일 생성 (railway.json × 3, requirements.txt, CORS env var 처리)
- [x] Railway 배포 시 ReferenceError: crypto is not defined 수정 (main.ts polyfill + engines 명시)
- [x] Railway 클라이언트 빌드 시 @tailwindcss/oxide 네이티브 바이너리 오류 수정 (nixpacks.toml)
- [x] 도시 조회 및 메일 서비스 디버깅용 로그 추가
- [x] Railway SMTP IPv6 ENETUNREACH 수정 (main.ts dns ipv4first)
- [x] SSR 페이지 도시 목록 미호출 수정 (NEXT_NEST_URL → NEXT_PUBLIC_NEST_URL 3곳)
- [x] Railway SMTP Connection timeout 수정 (Resend HTTP API로 교체)
- [x] tb_comment updated_at 없음 오류 수정 (@UpdateDateColumn 제거)
- [x] 이미지 업로드 로컬 디스크 → S3 버킷으로 교체 (aws-sdk, CommonModule)
- [x] Cloudflare R2 연동 및 403 공개 접근 수정 (Railway Tigris → R2 교체)
- [x] 메일 서비스 Resend → Brevo 교체 (무료 플랜 타인 발송 제한 해결)
- [x] S3Service 개발/프로덕션 분기 — NODE_ENV 기준 로컬 디스크 vs R2 자동 전환
- [x] 소셜 로그인 구현 — Google·Kakao·Naver OAuth2 (Passport 전략 + 프론트 소셜 버튼·콜백 페이지)
- [x] 마이페이지 소셜 계정 연동 — 연동/해제 UI + link-init 코드 발급 → OAuth 리다이렉트 → 콜백 link 모드 처리
- [x] 마이페이지 새로고침 시 로그인 페이지로 튕기는 버그 수정 — Zustand persist hydration 타이밍 (_hasHydrated 플래그)
- [x] 일정 수정 시 도시값 초기화 버그 수정 — currentCityNum 스토어 추가, PlanEditLoader·SavePlanModal 연동
- [x] 일정 수정 시 캘린더 날짜 미표시 버그 수정 — currentStartDate·currentEndDate 스토어 추가, Calendar useEffect 동기화
- [x] 카카오 인앱 브라우저 구글/네이버 로그인 차단 처리 — UA 감지 후 버튼 비활성화 + 외부 브라우저 유도 안내
- [x] 플랜 페이지 반응형 — 모바일 하단 탭바(검색/일정/지도) + 데스크톱 3패널 유지
- [x] 플랜 반응형 마커 미렌더링 수정 — MapContainer 중복 마운트 통합(데스크톱·모바일 단일 트리)
- [x] SearchContainer 버튼 토글 — 날짜에 이미 추가된 장소는 '삭제하기'로 전환 (addedPlaceIds Set)
- [x] 일정 추가 slide-in 애니메이션 — placeCardIn keyframe + useMemo/useEffect 새 항목 감지
- [x] 메인 커뮤니티 탭 게시글 미표시 수정 — res.data → res.data.data (페이지네이션 응답 구조 불일치)
- [x] 다크모드 블루/인디고 색상 정합성 수정 — 장소 썸네일·액션버튼·날짜·링크 뉴트럴화
- [x] 메인 포인트 컬러 인디고/바이올렛 → 로즈/핑크 전환 — 전체 20개 파일 교체
- [x] 토스트 위치 우측상단 → 하단 중앙 전환 + 슬라이드 애니메이션 교체
- [x] 배포 보안 점검 — WebSocket JWT 인증 / Rate Limiting / FastAPI CORS 수정 + security.md 규칙 추가
- [x] 보안 2차 점검 — AI 프롬프트 인젝션 방어 / npm audit fix / Next.js 15.5.15 / remotePatterns R2 추가
- [x] 토스트 너비 반응형 — 모바일 전체폭 / 태블릿 384px / PC 448px
- [x] 브랜드 색상 팔레트 오션 블루로 전면 교체 — #2563EB / #DBEAFE / white 기반, FAQ·환율·Cities 포함 전체 적용
- [x] Pexels API 연동 — 도시 추가(POST /api/city) 시 대표 이미지 자동 저장
- [x] 도시 중복 등록 방지 — cityName + country 조합 중복 시 409 반환
- [x] plan.service.ts resolveCity에 Pexels 이미지 연동 — 일정 저장 시 신규 도시도 이미지 자동 저장
- [x] 인기 여행지 도시 목록 ISR → SSR 전환 — cache: 'no-store'로 도시 추가 즉시 반영
- [x] ai-server 자동정렬 개선 — 숙소 시작/종점, 카테고리 누락 유실 수정, 식사 횟수 제한, 시간대 슬롯 위치 배치
- [x] ai-server 자동정렬 LLM 주도 구조 전환 — Gemini 2.5 Flash가 정렬·시간대 부여, 코드는 검증 가드레일, 클라이언트 시간대 배지
- [x] 커뮤니티 게시글에 일정 첨부·복제 기능 — tb_community.plan_num FK + 본인 소유 검증, POST /clone-plan으로 일정 깊은 복사, 작성 모달 셀렉트, 상세 페이지 일정 카드 + 일자별 아코디언 + 가져가기 버튼
- [x] 커뮤니티 서버 사이드 키워드 검색 + 인기순/최신순 정렬 — GET /community?keyword=&sort=popular|latest, 프론트 400ms 디바운스 서버 요청, 토글 버튼 UI
- [x] 실시간 알림 — NotificationGateway(/notification namespace) + useNotification 훅, 댓글·좋아요 시 게시글 작성자에게 WebSocket 전달, 헤더 벨 아이콘 + 드롭다운
- [x] 공개 일정 가로 슬라이더 + 읽기전용 뷰 — GET /plan/public, /plan/view/[planNum] 페이지, PublicPlanSlider(최신순/장소많은순), CommunityList·CityHub에 삽입
- [x] 공개 일정 장소순 정렬 TypeORM databaseName 런타임 오류 수정 — addSelect alias orderBy → 서브쿼리 인라인
- [x] 커뮤니티 무한스크롤 — '더 보기' 버튼 제거, IntersectionObserver sentinel div (rootMargin 200px)로 자동 다음 페이지 로드
- [x] 커뮤니티 신고 기능 — tb_report 테이블, POST /community/:id/report + /comment/:id/report, 게시글·댓글·대댓글 신고 버튼 + 모달, 중복 신고 409 처리
- [x] ai-server 챗봇 데드 코드 정리 — 미사용 chat_stream 함수 + AsyncGenerator import 제거 (Agent loop로 대체되어 호출처 없음)
- [x] 의존성 보안 취약점 수정 — client high 2건(axios 1.16.1·Next.js 15.5.18) 해결, server moderate 10→4건. npm audit fix(비-breaking), 두 빌드 통과. 남은 건 aws-sdk 메이저 다운그레이드 요구라 보류
- [x] plan 페이지 UX 버그 3건 수정 — 도착일 클릭 시 달력 즉시 열기 / 다크모드 전환 시 지도 위치 초기화 방지 / 카테고리 선택 후 텍스트 검색 시 필터 자동 초기화
- [x] 캘린더 react-day-picker 제거 → date-fns 직접 구현 — 월 선택 그리드, 범위 선택, 다크모드 완전 대응
- [x] 캘린더 도착일 UX 수정 — 도착일 버튼 클릭 시 출발일 고정 후 도착일만 재선택 모드(selectingEnd)
- [x] 장소 카드 카테고리 이모지 배경 + 가격대 배지 — photo API 대신 placeTypes.json 이모지·색상 배경, priceLevel Basic SKU 추가
- [x] Places API 호출 절감 — 진입 자동 검색 제거, 60개 버퍼 후 스크롤 무한 페이지네이션(20개씩)
- [x] 해외 도시 검색 시 국내 장소 노출 + 맵 자동 이동 버그 수정 — locationRestriction ±0.18° 박스 + selectedPlace 초기화
- [x] 검색 카테고리 다양화 — tourist 4개·restaurant 2개 서브쿼리 분산 + hotel/transport 카테고리 독립 추가
- [x] 검색 결과 bounds 이중 필터 — API restriction 우회분 클라이언트 후처리
- [x] 도시 진입 시 지도 줌 13 자동 설정
- [x] 이 지역 검색 카테고리 유지 + hotel·transport 해제 시 재검색 + 선택 시 버튼 즉시 표시
- [x] 텍스트 검색 시 cityCenter restriction 제거 — 다른 도시(하네다 공항 등) 검색 안 되는 버그 수정
- [x] 헤더 여행 계획 → 도시 검색 모달로 연결 (CitySearchModalContent 분리)
- [x] 계획 패널 접기 시 부모 박스 잔존 + 모바일 레이아웃 깨짐 수정 (isCollapsed 부모로 이동)
- [x] 장소 상세 패널 슬라이드 방향 수정 — 우측 진입 → 좌측 진입 + cubic-bezier 이징
- [x] fullReset에 searchTypes·showAreaSearch 누락 수정 — 페이지 재진입 시 카테고리 잔존 버그
- [x] plan 레이아웃 언마운트 시 fullReset 추가 — 로고 클릭 등 모든 이탈 경로에서 상태 정리
- [x] ai-server Place 모델·프롬프트 검색 타입(shopping·bar·transport) 대응
- [x] 모바일 뒤로가기 시 메인 이동 안 되는 버그 수정 — popstate에서 장소 없을 때 router.push('/') 추가
- [x] 공개 일정 URL 복사 공유 버튼 — Share2 아이콘, navigator.clipboard, 토스트 확인
- [x] 마이페이지 일정 보기 지도+탭+목록 레이아웃으로 교체 — PlanViewReadonlyClient와 동일한 UI, /plan/:planNum API 유지
- [x] planview·마이페이지 마커 클릭 InfoWindow 팝업 제거
- [x] 날짜 탭 전환 시 해당 날짜 1번 마커로 지도 자동 이동
- [x] 마이페이지 프로필 수정 — 닉네임 인라인 편집 + 프로필 이미지 업로드 (PATCH /api/user/me, useAuthStore profileImg·setProfile 추가)
- [x] 커뮤니티 게시글 이미지 업로드 UI — 이미 구현돼 있었음 확인
- [x] 전역 error.tsx 추가 — 재시도/홈 이동 UI
- [x] 리뷰 CRUD — GET(장소별)/POST/DELETE + 장소 상세 패널 API 연결
- [x] 알림 읽음 처리 — 드롭다운 열기 시 markAllRead() 이미 구현돼 있음 확인
- [x] 일정 공항·호텔 자동배치 — 날짜 확정 시 TripSetupModal, SlotItem 고정 렌더링, 날짜별 슬롯 개별 변경
- [x] 서버 구조화 로깅 — HTTP 인터셉터 + 전역 예외 필터 + 서비스 레이어 Logger (Auth·Plan·Community)
- [x] ai-server 구조화 로깅 — HTTP 미들웨어 + 서비스 Logger (sort), LLM 응답시간 포함
- [x] place-search ai-server → NestJS 이전 — JWT 인증·Rate Limiting 적용, ai-server는 Gemini 정렬 전담
- [x] 공항·호텔 검색 /api/api 이중 경로 404 버그 수정 — TripSetupModal·SlotEditModal
- [x] AI 채팅 도우미 + 일정 자동생성 — POST /api/chat (B), POST /api/generate (C), AiChatPanel FAB, PlanContainer "AI로 채우기" 버튼
- [x] ai-server 챗봇 답변 품질 안정화 4건 — 답변단계 톤 지시 주입(_REPLY_TONE_NUDGE), follow_ups Pro 생성, tool/답변 temperature 분리(0.2/0.8), 빈 응답 강제 재생성(_force_plain_reply)
- [x] AI 자동생성 장소 Google Places resolve 연동 — POST /place-search/resolve, 실제 place_id·좌표 확보 후 dayPlans 삽입
- [x] AI 채팅 장소 추가 액션 — "추가해줘" 요청 시 action JSON 응답, 날짜 드롭다운 + 추가 버튼 카드 UI
- [x] 챗봇 프롬프트 트리거 확장 + 가독성 개선 — "자동으로 짜줘/일정 짜줘" 등 다양한 표현 인식, day_plans 빈 경우 날짜 설정 안내, ol 순서 리스트 렌더링 추가
- [x] place-search JWT 가드 제거 — 비로그인 공항·호텔 검색 + AI resolve 401 버그 수정
- [x] [AiChatPanel] 에러 메시지 UI — AI 서버 실패 시 피드백
- [x] [AiChatPanel] 중복 요청 방지 — loading 중 Enter도 차단
- [x] [AiChatPanel] ActionCard 날짜 미선택 시 버튼 비활성화 + 추가 완료 후 카드 제거
- [x] [AiChatPanel] 대화 히스토리 AI 전달 — 최근 N개 messages 포함
- [x] [AiChatPanel] 세션 대화 내역 sessionStorage 백업/복원
- [x] [AiChatPanel] city 미설정 시 안내 메시지 표시
- [x] [AiChatPanel] 장소 추가 실패 시 스낵바 에러 표시
- [x] [AiChatPanel] 패널 높이 max-h-[70vh] 전환 + 모바일 safe-area 대응
- [x] AI 챗봇 빠른 질문 칩 4종 + 대화 초기화 버튼
- [x] AI 챗봇 패널 오픈 시 일정 자동 분석 안내 메시지
- [x] AI 챗봇 프롬프트 개선 3종 (한국어 강제·중복 장소 제외·여행 기간 컨텍스트)
- [x] AI 응답 취소 버튼 (AbortController — loading 중 빨간 X)
- [x] AI 자동생성 식당·카페 추천 강화 — 날짜별 식당 2곳·카페 1곳 필수 프롬프트 + resolve 카테고리 힌트 적용
- [x] AI 빈 날짜 자동생성 버튼 + 챗봇 일일 일정 정렬 — 일부 날짜 작성 후에도 빈 날짜 채우기 표시, 챗봇 장소 추가 후 자동 정렬
- [x] AI 채우기/자동정렬 FAB 우선순위 수정 — 현재 날짜에 정렬 가능 장소가 있으면 자동정렬 버튼 우선 표시
- [x] [ChatPanel] WebSocket 재연결 로직 + 연결 끊김 UI 피드백
- [x] [ChatPanel] 채팅방 목록에 마지막 메시지·시간 표시
- [x] [ChatPanel] 이전 메시지 더보기 (페이지네이션 — before 파라미터 활용)
- [x] [ChatPanel] 프로필 이미지 표시 — Gateway join 시 senderProfile 전달
- [x] [공통] 다크모드 누락 색상 수정 — ChatPanel text-gray-* dark: 추가
- [x] AI 챗봇 UX 개선 — 동적 컨텍스트 칩 + 스타일 온보딩 + ActionCard 리디자인 + SSE 스트리밍
- [x] AI 프록시 JWT 가드 제거 — 비로그인자도 채팅·자동생성·정렬 접근 가능
- [x] Railway FASTAPI_URL 프로토콜 누락(Invalid URL) 수정
- [x] 챗봇 장소 추가 후 정렬 시 슬롯(호텔·공항) 유실 버그 수정
- [x] 챗봇 장소 추천 개수 상한 8 → 12개로 증가
- [x] 챗봇 UX 개선 4종 — action 스트리밍 토큰, resolve 병렬화, 스타일칩 조건 정합, 추가 취소 버튼
- [x] AI 챗봇 대화 메모리 + 근처 장소 실시간 주입 — conversation_city 추적, nearby Places API B안 구현
- [x] 챗봇·자동생성 정렬 후 슬롯(공항·호텔) 위치 깨짐 수정 — dayIndex 기준 before/after 분리
- [x] AI 챗봇 UI 개선 4종 + 히스토리 버튼 — textarea 입력창, 타임스탬프, 패널 드래그 리사이즈, 이전 대화 접기
- [x] AI 챗봇 Agent화 (옵션 B) — Gemini function calling + Streaming Thinking + diff 미리보기. Tool 4종(search_places·get_weather·propose_add·propose_replace), Agent loop 최대 5 step, SSE thinking/thinking_result 이벤트, ThinkingBox 접힘 UI, ActionCard 교체 diff 표시
- [x] AI 챗봇 Agent 깊이 강화 v2 — 시스템 프롬프트 4단계(PLAN/RESEARCH/VERIFY/PROPOSE) 재설계, Tool 3개 추가(compare_places·evaluate_day_balance·get_trip_context), agent_service에 _day_plans 컨텍스트 주입, ThinkingBox에 신규 tool 아이콘 매핑
- [x] 챗봇에서 "전체 일정 짜줘" 시 /ai/generate 분기 — ActionCard 대신 날짜별 자동생성 + 정렬 실행
- [x] AI 챗봇 자연스러운 대화 패턴 고도화 6종 — propose date 추론·동적 칩·few-shot·폴백 좌표·히스토리 fallback·응답 길이 가이드
- [x] AI 챗봇 추가 개선 16종 (버그픽스·품질·UX) — skip day, 윈도우 확장, 날씨 폴백, 분류 강화, propose 남용 방지 등
- [x] 챗봇 자연스러움 고도화 — ①지도 미리보기('지도에서 보기' 버튼) ②ActionCard 인라인 교체 ③능동적 끼어들기(패널 열렸을 때, 동선고립·식당카페없음·과밀 조건, 클라 휴리스틱)
- [x] 일정 PDF/이미지 내보내기 (선택) → 이미 있음(PlanExportMenu — .ics·이미지·오프라인)
- [x] 관리자 어드민 — 신고 처리, 도시 관리 (선택) → 이미 있음(/admin 신고·도시·회원)
- [ ] Sentry 에러 모니터링 연동 (선택)
- [x] 리뷰 좋아요(tb_review_like) 구현 — DB 테이블은 있으나 API·UI 미구현
- [x] 리뷰 평점 집계 — 장소별 평균 평점 계산 및 표시 미구현
- [x] 공개 일정 가져가기 검증 — plan/view 페이지 가져가기 버튼 추가 + POST /plan/:id/clone 엔드포인트 구현
- [x] 서버 ESLint 자동 포맷 정리 — auth/community/plan/review 긴 줄 포맷 반영
- [x] plan 페이지 UX 5종 수정 — 날짜 미선택/전체보기 버튼 disabled, AI 진행 피드백, 모바일 탭 자동 전환, 접힌 패널 호버
- [x] 챗봇 고도화 — 페르소나 강화 + AI 주도 팔로업 + 웰컴 메시지 개성화 + ThinkingBox 개선
- [x] ActionCard resolve 도시 불일치 버그 수정 — conversation_city 미전달로 장소 추가 실패
- [x] LangChain 자동 retry 비활성화 — 504 시 2분+ 블로킹 → 즉시 502 반환
- [x] propose_add/replace_places place_city 파라미터 추가 — 교토 일정에 오사카 장소 resolve 실패 버그 수정
- [x] resolvePlace 쇼핑 includedType 제거 + 도시명 스코어링 제거 — 돈키호테 등 쇼핑 장소 resolve 실패 근본 수정
- [x] 공항·호텔 설정 UX 개선 — 날짜 재선택마다 모달 재노출 → tripConfig 비었을 때만 자동 안내, 모달 헤더에 '왜 떴는지+선택사항' 안내 추가
- [x] 프론트 코드 점검 + 중복 정리 3종 — PlaceSearch 공용 컴포넌트 추출(검색 모달 중복 제거), 인라인 primary 버튼→공용 Button, PlanContainer 956→734줄 SlotItem·PlaceItem 분리
- [x] 거대 컴포넌트 분리 2종 — CommunityDetailClient 970→660줄(CommentItem·AttachedPlanCard), MyPageClient 621→470줄(PlanCard·SocialLinkSection), 공유 타입 community/plan + formatDateTime 유틸 추출
- [x] 챗봇 응답 품질 강화 — 하이브리드 모델(tool=Flash·답변=Pro) + 프롬프트 깊이/감성 묘사 강화로 단답 해소
- [x] 챗봇 마크다운 렌더링 강화 — AiBubble 표준 GFM 세트(헤딩·코드·인용구·링크·구분선·테이블) 지원, Claude/GPT 풀폭 텍스트 스타일 유지
- [x] 정렬 DeadlineExceeded 타임아웃 수정 — Flash thinking_budget=512로 추론 폭주 제한 + 타임아웃 35→45초
- [x] 챗봇 "[적용] 버튼" 안내 후 버튼 미표시 버그 수정 — AI 주도 교체 제안 시 propose_replace_places tool 호출 의무화 + 유령 버튼 언급 금지 규칙 + 마크다운 강조 깨짐 방지
- [x] 챗봇 유저 메시지 줄바꿈 미표시 수정 — Shift+Enter로 넣은 \n이 버블에서 한 줄로 붙던 문제, whitespace-pre-wrap 적용
- [x] 챗봇 [생성] 버튼 미표시 수정 — 날짜별 도시 말하면 AI가 "짜드릴게요"만 하고 generate_full_itinerary tool 미호출하던 문제, 호출 의무화 + 복귀일 _skip few-shot 추가
- [x] 챗봇 [적용]·[생성] 버튼 미표시 근본 보정 — 답변 후 일관성 검증. Flash(tool)·Pro(답변) 분리 구조라 Pro가 "버튼 누르세요"라고 써도 Flash가 propose를 빠뜨리면 버튼이 안 뜨던 잔존 문제. 프롬프트 강화로는 100% 못 막아, Pro 답변 생성 후 proposals가 비었는데 답변에 [적용]·[생성] 키워드가 있으면 tool_llm을 1회 더 강제 호출(_force_propose)해 누락된 propose를 끌어내 채운다. 정상 케이스는 추가 호출 0회. agent_service.py
- [x] 챗봇 대화 잔존 근본 수정 — 이전 수정(언마운트 cleanup에서 단일 SESSION_KEY 제거)은 cleanup 타이밍에 의존해 메인 경유 재진입 시 잔존이 남던 문제. ① 고정 키를 chatSessionKey(planNum, city) 동적 키로 교체(수정=edit:{planNum}/신규=new:{city})해 다른 일정·새 일정은 키 자체가 달라 복원 불가. ② clearAllChatSessions()(prefix 일괄 제거)를 layout 언마운트 cleanup + CitySearchModal 신규 진입점에서 호출해 타이밍 무관하게 비움. types.ts·useChatMessages.ts·(plan)/layout.tsx·CitySearchModal.tsx
- [x] 테스트 코드 작성 — NestJS(서비스 단위 테스트), 클라이언트(주요 훅·컴포넌트) 전무 → 이미 있음(server jest 229·ai-server pytest 209, 2026-12-04)
- [x] 검색 결과 정렬 기준 개선 — 평점×log(리뷰수) 인기도 점수로 카테고리 편향 제거
- [x] 쇼핑 카테고리 필터 오분류 수정 — store·supermarket 제거, 구체적 쇼핑 타입으로 교체
- [x] 검색 결과 더 보기 버튼 — 스크롤 영역 밖 하단 고정
- [x] 더 보기 서브쿼리 분할 호출 — 첫 검색 3번, 더 보기 시 카테고리별 나머지 서브쿼리 순차 API 호출
- [x] 더 보기 버튼 조건부 표시 — ResizeObserver로 스크롤 가능 여부 감지, 불가 시에만 버튼 표시
- [x] 검색 로직 원래 방식 복원 — 전체 서브쿼리 한번에 호출 후 버퍼에서 20개씩 append
- [x] 쇼핑·바·호텔·교통 카테고리 선택 즉시 자동 검색 — 이 지역 검색 버튼 단계 제거
- [x] 교통 마커 색상 일자별 통일 + 숫자 표시로 변경
- [x] 자동생성 중간 역 삽입 — 1.5km 초과 구간 Haversine → nearby-transit → Gemini select-transit → resolvePlace 삽입
- [x] estimate_budget 하드코딩 단가 테이블 → Gemini LLM 추정으로 교체 (도시별 물가 AI 직접 판단)
- [x] 교통 장소 카테고리 그룹핑 제외 — 원래 순서 그대로 배치 (이동일 역/터미널이 섹션 헤더 없이 표시)
- [x] 공항 anchor 방향 수정 — 도착공항→첫관광지 / 마지막관광지→출발공항 (기존은 출발공항이 anchor라 중간좌표가 바다)
- [x] anchorAfter null 리터럴 TS never 타입 빌드 에러 수정 — anchorAfter 변수 제거, anchorBefore만 filter 사용
- [x] select_transit 후보 검증 추가 — Gemini 환각 역명 반환 시 경고 로그 + 첫 번째 후보 fallback
- [x] 자동생성 중간 역 누락 버그 수정 — 정렬 전 순서로 역을 삽입해 sort가 관광지 재배치 시 역이 엉뚱한 구간에 남던 문제. 정렬 먼저 → 정렬된 순서에 anchor 붙여 역 삽입으로 순서 교정
- [x] 챗봇 자동생성 진행 피드백 UX — 정적 메시지 1개 대신 단계별("N일차 장소 조회 중 2/3", "동선 정렬 중") 실시간 갱신 + 진행 중 메시지에 타이핑 점 표시(isPending)
- [x] AI 작업 중 패널 잠금 — 전역 aiBusy 스토어 플래그 추가, 챗봇 자동생성·PlanContainer 채우기/정렬 시 set, SearchContainer·PlanContainer에 차단 오버레이로 동시 dayPlans 수정 방지
- [x] 챗봇 자동생성 LLM 의도 분류 전환 — 클라이언트 정규식 분기(detectFullGenerate·detectMultiCityPlan) 제거, ai-server Agent에 generate_full_itinerary tool 추가해 LLM이 문맥으로 자동생성 의도·날짜별 도시 판단 → 생성 확인 카드(GenerateCard) → runGenerate 실행
- [x] 타임라인 이동시간 배지 — 장소 카드 사이 '다음까지 도보 약 N분' 표시. Haversine 직선거리 추정으로 Routes API 미호출(과금 0), 2km 초과는 '차로 이동' 분기, 좌표 0,0은 생략. walkEstimate.ts·PlaceItem·PlanContainer
- [x] ai-server LLM 호출 실패 로깅 개선 — 기존엔 모든 LLM 예외를 "AI 응답 실패" 한 줄로 삼키고 error_type(클래스명)만 로깅해 Gemini 크레딧 소진(429 RESOURCE_EXHAUSTED) 같은 명확한 사유가 안 보였다. core/llm_errors.py(is_quota_error/user_message/QUOTA_MESSAGE) 신규, agent_service·chat_service(채팅·생성)·sort_service·estimate_budget의 except에서 본문(str(e)) 로깅 + 429일 때만 사용자에게 별도 안내. 에러 원문은 로그에만, 사용자엔 상수 메시지만(security.md 준수)
- [x] searchText 비용 절감(1+4) — 공항·호텔·역 검색 search()의 FIELD_MASK에서 rating·userRatingCount 제거. 결과 UI(PlaceSearch.tsx)가 이름·주소만 띄우고 평점을 안 쓰는데 Pro 티어($32/1000)로 과금되던 순수 낭비 → Basic 티어(무료·무제한) 전환. PlaceSearch 검색 최소 2글자 가드(MIN_QUERY_LENGTH) 추가로 1글자 낭비 호출 차단. place-search.service.ts·PlaceSearch.tsx
- [x] searchText 비용 절감(2+3) — resolve·nearby 인메모리 결과 캐싱(A안). 같은 (장소명·도시·카테고리) resolve, 같은 (라운딩 좌표·카테고리·반경) nearby 재호출 시 저장값 반환해 Places 재호출 차단. 자동생성 반복·동선교정 같은 중심 반복 호출 흡수. resolve TTL 24h·nearby TTL 1h, 좌표 소수 3자리(≈110m) 라운딩으로 미세 좌표차 묶음. 핵심: 정상 결과(찾음/정상 null/빈배열)만 캐싱하고 catch(타임아웃·429) 경로는 저장 안 함 → 일시 실패가 TTL 동안 고착되지 않고 재시도 보존. 기존 스코어링·도시검증·정렬 로직 변동 없음(캐시 미스 시 100% 동일 동작). 클라·DB·엔드포인트 변경 0, place-search.service.ts 단일 파일
- [x] 환율 소스 교체 (수출입은행 고시환율 → 실시간) — 수출입은행 API는 영업일 1회 발표 고시환율이라 주말·공휴일엔 며칠 묵은 값(6/8 조회 시 6/5 값 1528원)이 떠 네이버 실시간(1557원)과 크게 벌어지던 문제. open.er-api.com(무인증·무료, USD base)으로 교체 — KRW base 직접 계산으로 정밀도 유지(JPY 100엔 기준, CNH→CNY 대체), 소수점 2자리 표시, fetch revalidate 600s. 302 쿠키 핸들링·7일 fallback 로직 제거로 라우트 단순화. EXCHANGE_API_KEY 불필요(railway.md 갱신), 갱신 주기 1분→10분, 부제목 '참고용' 안내. client/src/app/api/exchange/route.ts·ExchangeRate.tsx
- [x] plan 좌측 패널 AI-first 개편 — 자동생성이 메인 여정이 되면서 좌측 패널을 Calendar 공통 영역 + AI/검색 탭(LeftPanel 신설)으로 분리. 일정 비면 AI 탭·채워졌거나 수정모드면 검색 탭으로 시작(세션 중 자동 전환 없음). 모바일 하단 탭 AI|검색|일정|지도 순서로 변경 + 활성색 rose 잔재를 브랜드 블루(#60A5FA)로 보정. 챗봇 진입점 단일화 — MapContainer FAB·AiChatPanel sidebar 모드 제거, isDesktop(matchMedia) 분기로 데스크톱(좌측 패널)·모바일(하단 탭) 중 한쪽만 마운트해 대화 sessionStorage 이중 기록 방지. aiBusy 중 Calendar 차단 오버레이 추가
- [x] 좌측 패널 현재 여행지 표시 블럭 — AI 탭 기본화로 검색바가 안 보여 어떤 도시 일정인지 알 수 없던 문제. 패널 최상단 MapPin+여행지 블럭, 라벨은 dayCities(다도시 ' · ' join)→URL city→일정 이름(수정 모드) 순 폴백, 미설정 시 검색 유도 문구
- [x] 모바일 날짜 확정 시 AI 탭 자동 전환 — 신규 진입(교통/숙소 미설정)에서 검색 탭의 Calendar로 날짜 확정 시 AI 탭으로 점프해 자동생성 흐름으로 잇기. LeftPanel onDatesConfirmed 콜백 → PlanPageClient setActiveTab('ai'). !isDesktop·첫 셋업일 때만, 날짜 재선택 시엔 탭 강탈 방지로 전환 안 함
- [x] 도시 진입 시 1회 자동검색 제거 — AI-first 흐름에서 진입 자동검색(initialQuery로 Places 호출)은 검색 결과를 미리 채울 필요가 줄고 검색 탭 안 여는 사용자에게도 호출이 나가던 낭비. SearchContainer 마운트 useEffect의 setSearchParams(initialQuery) 삭제. 입력창엔 도시명만 채워 둬 검색 버튼 1번으로 검색 가능, 지도 중심은 initialCenter로 유지
- [x] 검색 탭 빈 상태를 검색 유도 CTA로 교체 — 자동검색 제거 후 빈 결과에 '지도를 움직이면...' 안내만 떠 검색 버튼을 눌러야 함이 안 드러나던 문제. 미검색 상태엔 도시명+[장소 검색] 버튼(handleSearch)으로 유도, 검색 후 0건은 '결과 없음'으로 분리(hasSearched 로컬 플래그). 모바일·PC 공통, 색 토큰 표준화, 미사용 Map import 제거

## 2026-05-29 — 피드백 반영 (스낵바·닉네임·도시선택·커뮤니티)

- [x] 스낵바 진행 바를 info 타입에만 표시 — success/error/warning은 바 제거
- [x] 닉네임 중복방지 — tb_user.name UNIQUE 제약 + 회원가입·프로필수정 검사, 소셜 가입 이름 충돌 자동 보정
- [x] 일정 저장 모달 도시 선택 UI 개선 — native select → 검색 가능한 커스텀 드롭다운
- [x] 커뮤니티 글 작성 후 목록 미반영 수정 — 작성 시 검색·정렬·도시필터 초기화 후 재조회
- [x] 닉네임 자동생성기 — 회원가입·프로필수정 옆 랜덤 생성 버튼 (형용사+명사+숫자)
- [x] 비밀번호 정규식 — ASCII 특수문자 1자 이상 필수 + 문자셋 한정(공백·한글·이모지 거부), 서버·클라 동시 수정
- [x] 커뮤니티 좋아요 연타 시 알림 중복 발송 수정 + 댓글/대댓글 Enter 등록 — 응답 느릴 때 토글 연타로 재좋아요 알림이 여러 번 가던 문제(isLikingRef 진행 중 차단), textarea onKeyDown(Enter 등록·Shift+Enter 줄바꿈·IME 가드)
- [x] 날짜·공항 선택 UX 리워크 — 출발일 클릭 시 범위 초기화 방지(도착일 유지 재선택), 선택 안내 헤더 + N박N일 표시, 공항 왕복/편도 토글(왕복은 한 번 검색으로 양쪽 적용)
- [x] 챗봇 생성 카드 도시순서 버그 + 경유지 삽입 개선 — GenerateCard day_cities 날짜순 정렬, sort_prompt 교통 거점 앵커 규칙, insertTransitStops 이중 임계값+회색지대 Routes(실제 도보시간) 폴백·도시간 출발/도착역 2개 분리, /place-search/walk-distance 신설
- [x] 자동생성 역 삽입을 '도착지 하차역' 방식으로 단순화 — 거리 3단계 분기(중간역/도시간 2개) 제거, 모든 구간에서 도착지 근처 하차역 1개를 목적지 바로 앞에 삽입(공항→하카타역→텐진 형태). 도보권(0.8km) 생략·회색지대(0.8~2.5km) 실제 도보시간 판단은 유지, 역 후보 0개면 자연 생략(전 세계 대응). useChatMessages.ts
- [x] 자동생성 하차역 전면 누락 버그 수정 — NestJS AiProxyController에 `/ai/select-transit` 프록시 라우트가 빠져 404. findTransitStop이 매 구간 catch로 빠져 하차역이 하나도 안 들어가던 문제. DTO(SelectTransitRequest)·service(forwardSelectTransit)·controller(@Post select-transit, 30/분) 추가. FastAPI는 이미 /api/select-transit 제공 중이었음
- [x] 공항 검색 도시명만 입력 시 0개 버그 수정 — "인천"만 치면 Google이 1순위를 인천광역시(locality)로 잡아 includedType:airport 필터에 0개로 걸림. airport 타입이고 "공항" 미포함이면 textQuery에 "공항" 자동 추가("인천"→"인천 공항"). 중복 방지로 이미 "공항" 포함 시 그대로. 실제 API로 인천·김포·간사이·나리타 검증. place-search.service.ts

> ⚠️ tb_user.name UNIQUE 제약은 기존 중복 닉네임이 있으면 동기화 실패 — 배포 전 중복 정리 필요

## 2026-05-21 — AI 챗봇 Agent 고도화 v3

- [x] Tool 결과 캐싱 — 세션 내 동일 인자 중복 호출 방지
- [x] 병렬 Tool 호출 — asyncio.gather로 같은 step 다중 tool 동시 실행
- [x] get_directions Tool 추가 — 이동 시간·교통수단 추천
- [x] estimate_budget Tool 추가 — 도시별 단가 기반 예산 추정
- [x] 장기 메모리(요약) — 6턴 너머는 LLM 요약해서 system에 주입

## 2026-05-22 — 다도시 generate resolve 도시 fallback 수정

- [x] dp.city 빈 문자열 시 dayCities 매핑 → 기본 city 순으로 fallback — useChatMessages.ts

## 2026-05-22 — 다도시 자동생성 지원

- [x] GenerateRequest에 day_cities(날짜→도시명 매핑) 필드 추가 — ai-server/core/models.py
- [x] generate_prompt에 날짜별 도시 컨텍스트 주입 — ai-server/core/prompts.py
- [x] generate() 함수에 day_cities 포맷 로직 추가 — ai-server/services/chat_service.py
- [x] dayCities를 Zustand 스토어로 이동 — client/src/store/usePlanStore.ts
- [x] handleGenerate에 dayCities 전달 — client/src/components/plans/PlanContainer.tsx
- [x] 챗봇 generate 분기에도 dayCities 스토어 구독 — client/src/components/plans/ai-chat/hooks/useChatMessages.ts

## 2026-05-21 — AI 챗봇 UI 모더나이즈 (Linear/Vercel 풍 + 우측 사이드시트)

- [x] 사이드시트 레이아웃 — FAB+팝업 → 우측 sheet (지도 위 오버레이, 풀하이트 420px)
- [x] 헤더·입력창 중성 톤으로 교체 — 그라디언트 제거, zinc 베이스 + 단색 액센트
- [x] 메시지 버블 — 아바타 제거, AI는 풀폭 텍스트 / 유저는 zinc-900 단색 버블, 폰트 14px·줄간 1.65
- [x] ThinkingBox·ActionCard·칩 — zinc 톤으로 재조정, 체크박스·Day 카드도 모노톤
- [x] FAB 컴팩트 단색 zinc-900 원형으로 교체

## 2026-05-18 작업 우선순위 — AI 챗봇·자동생성·대화 서버 리뷰

### P0 — 보안·비용 리스크 먼저 차단

- [x] 채팅방 WebSocket 권한 검증 — joinRoom/sendMessage에서 JWT 사용자 기준 room membership 확인, 방 멤버가 아니면 join/send 거부
- [x] 채팅 메시지 조회 보호 — GET /chat/rooms/:roomNum/messages에 JWT 가드 + room membership 검증 추가
- [x] ai-server 호출 보호 — /api/chat, /api/generate, /api/sort에 인증/서명 토큰 또는 NestJS 프록시 적용
- [x] ai-server rate limit 적용 — Gemini 비용 보호용 IP/사용자 단위 제한, 과도 호출 시 429 반환

### P1 — 자동생성 품질·정합성 강화

- [x] /api/generate 응답 검증 강화 — 요청 날짜 외 extra date 제거/거부, 날짜별 places 빈 배열 거부, 중복 장소 제거
- [x] 자동생성 카테고리 검증 — 관광지·식당·카페·쇼핑·자연·문화 허용값만 통과, 식당 2곳·카페 1곳 최소 조건 확인
- [x] Google Places resolve 정확도 개선 — locationBias/도시명 검증/후보 3개 스코어링으로 동명이소 장소 오삽입 방지
- [x] 자동생성 부분 실패 피드백 — resolve 실패 개수와 생성 결과 0건 상황을 Snackbar로 사용자에게 표시
- [x] 자동생성 후 정렬 연결 — 날짜별 장소 삽입 후 /api/sort 호출해 timeSlot 부여 및 동선 정렬

### P2 — 챗봇 안정성·UX 개선

- [x] LLM JSON 파싱 안정화 — structured output 또는 JSON schema 방식 적용, 코드블록 외 설명 섞인 응답 fallback 처리
- [x] /api/chat action 검증 강화 — action.places 타입/카테고리/개수 검증, 비정상 JSON은 사용자 노출 없이 일반 안내로 fallback
- [x] AiChatPanel 전송 로직 통합 — handleSend와 handleQuickReply 중복 제거, 빠른 질문에도 AbortController 적용
- [x] 챗봇 장소 추가 정렬 실패 복구 — 장소 추가 성공/정렬 실패 상태를 분리하고 재정렬 버튼 또는 안내 제공

### P3 — 운영·테스트 보강

- [x] ai-server timeout/retry 정책 명시 — Gemini 호출 지연·일시 실패 시 사용자 응답 시간 상한 설정
- [x] ai-server 단위 테스트 추가 — _extract_json, generate 응답 검증, chat action normalize 케이스
- [x] NestJS 채팅 권한 테스트 추가 — 비멤버 join/send/messages 거부, 멤버 정상 접근 검증
- [x] 운영 로그 정리 — LLM raw 응답/개인 메시지 과다 로깅 방지, error detail에 외부 API 에러 원문 노출 최소화
- [x] 왕복 공항 동선 정확화 — '같은 공항 복사'에서 출발지(집)·도착지(현지) 2개를 받아 가는편/오는편 자동 배치로 변경. 마지막날 귀국(현지 출국→집 도착) 슬롯 추가, 위치별 출발/도착 라벨 반전, TripSetupModal 왕복/편도 토글 제거, 정렬 3곳에 귀국 공항 누락 방지
- [x] 자동생성 하차역 누락 수정 — insertTransitStops가 출발지가 교통 거점(교토역)이면 도착지 하차역 삽입을 통째로 스킵하던 버그. 탑승역≠하차역이므로 도착지가 역일 때만 스킵하도록 변경 (교토역→이나리역→후시미이나리)
- [x] 도시 지역 필터 국내 탭에 '대한민국' 추가 — country가 '한국'/'대한민국' 둘 다 국내로 분류

## 2026-06-02 — resolve 도시 오삽입 + 삭제 전용 [적용] 버튼

- [x] 자동생성 동선 검증/교정 — resolve 후 같은 날 장소의 최근접 이웃 거리(Haversine)가 3km 초과면 '고립'으로 탐지(코드·무료, 중심점 방식의 두 구역 갈림 함정 회피), 나머지 장소 중심 + 같은 카테고리로 /place-search/nearby(반경 2km) 검색해 가까운 실재 장소로 교체. must_visit·슬롯(공항·호텔) 제외, 문제 날만 1회 교정, LLM 호출 0회. sort 미진입/실패 시 교체본 동기화 폴백 추가. client 단일 파일(useChatMessages.ts), 기존 nearby 엔드포인트 재활용으로 서버 변경 없음
- [x] 자동생성 must_visit(꼭 가고 싶은 곳) 강화 — 사용자가 "유니버설은 꼭 가고싶어", "기온 근처로"처럼 콕 집은 장소·랜드마크·세부지역을 generate_full_itinerary tool이 must_visit 배열로 추출 → GenerateAction → 클라이언트 → /ai/generate → ai-server generate_prompt까지 전 구간 전달, 각 장소가 속한 도시 날짜에 강제 포함(도시 자동 매칭). 부수로 NestJS GenerateRequest DTO에 hotel_name 누락도 수정(whitelist:true가 잘라내 도시이동일 출발역 추론에 미전달되던 버그). 파일: generate_full_itinerary.py(스키마+executor), models.py(GenerateRequest·GenerateAction), agent_service.py(_build_action·요약·시스템프롬프트), chat_service.py(generate 주입), prompts.py(원칙11·human변수), types.ts·useChatMessages.ts(클라 전달), ai-proxy.dto.ts(DTO 2필드)
- [x] 자동생성 동명 장소 타국 오삽입 + 삭제 전용 [적용] 버튼 미표시 수정 — 나라 일정에 '멘야고코로'·'동수원 공항버스터미널'(수원)이 들어간 버그. ① resolvePlace에 도시 geocode 좌표 locationBias 주입 + 결과 좌표 도시 중심 80km 초과 시 폐기(동명이소 차단) ② findTransitStop이 nearby-transit 후보 좌표를 그대로 사용(역 재resolve 왕복 제거 → 연쇄 오삽입 차단) ③ propose_replace에서 add_places 비어도 remove_names만 있으면 삭제 전용 action 반환 — `_build_action`의 `if not places: return None`이 삭제 제안을 버려 [적용] 버튼이 안 나오던 문제. ActionCard isRemoveOnly 분기 + 시스템 프롬프트 삭제 가이드 보강
- [x] 다른 날짜 역이 현재 Day 탭 상단에 잔존하는 버그 수정 — 같은 역(동일 place_id)이 여러 날 하차역으로 들어가면 Day 탭 전환 시 dnd-kit이 이전 날 동일 id 노드를 정리 못 해 긴테쓰나라 역(나라)이 Day1(오사카) 상단에 잔존 렌더. DndContext에 `key={selectedDate}`로 날짜 전환 시 DnD 트리 재마운트. must_visit 도입으로 다날 역 삽입이 늘며 드러난 잠복 버그. react-nextjs.md 규칙 추가
- [x] resolve 전건 400 수정 — locationBias radius 50km 상한 초과. resolve 도시 검증 작업에서 bias radius를 80km로 넣었으나 Google Places searchText는 radius 최대 50km만 허용 → geocode 성공한 모든 도시 resolve가 400으로 전멸(자동생성 장소 0개). BIAS_RADIUS_M=50_000(선호) vs CITY_RADIUS_KM=80(폐기 판정) 분리. railway.md 규칙 추가
- [x] Places API 비용 절감 — resolvePlace·searchNearbyTransit가 rating·userRatingCount를 받아 Pro 티어($32/1000)로 전 호출 과금되던 문제. 두 호출 모두 좌표/place_id만 쓰고 평점을 화면에 안 띄우므로 BASIC_FIELD_MASK(평점 제외)로 분리 → Basic 티어(무료·무제한) 전환. 화면에 평점 띄우는 search()·searchNearby()는 그대로 유지. place-search.service.ts
- [x] 챗봇 [적용]/[생성] 버튼 미표시 근본 수정 — "다양하게 버튼이 안 뜬다"의 공통 뿌리(Flash=tool·Pro=답변 분리로 답변 텍스트와 action 생성이 따로 놀아 어긋나면 조용히 텍스트만 나감)를 단일 지점에서 차단. ① 보정 트리거를 `not proposals`→`action is None`으로 변경(propose는 됐지만 _build_action이 빈 places로 None 반환하는 경로도 포함) ② 보정(_force_propose)까지 실패해 끝내 action이 None이면 답변에서 [적용]/[생성] 든 약속 문장만 정규식으로 도려내고 솔직한 대체 안내(_strip_button_promise)로 교체 — 없는 버튼 찾는 혼란 제거 ③ 스크린샷 근본 원인: cross-day '이동'(돈키호테 1일차→3일차)을 한 [적용]으로 약속해 절반만 실행되던 문제 → 시스템 프롬프트에 "한 [적용]=한 날짜 한 동작" 제약 추가, "빼고 이어서 다른 날 추가" 약속 금지. agent_service.py
- [x] 챗봇 '특정 날짜만 다시 짜줘' 부분 재생성 지원 — "첫날·둘째날만 다시 짜줘"가 전체 자동생성으로 잘못 분류되거나, 클라이언트 `if(hasNormal)continue` 가드에 걸려 이미 찬 날을 건너뛰고 빈 날만 채우던(정반대) 버그. generate_full_itinerary tool에 regenerate_dates 추가(LLM이 다시 짤 날짜 추출) → GenerateAction → runFullGenerate에서 해당 날만 기존 일반 장소를 비우고(슬롯 유지) 재충전. 삭제는 GenerateCard [다시 짜기] 승인 후에만 실행, 카드에 '기존 장소 비우고 다시 짜드려요' 명시. sort 시 existingPlaces를 슬롯만으로 잡아 지운 장소 부활 방지. 빈 날 채우기(regen 없음)는 기존 동작 유지. 파일: generate_full_itinerary.py·models.py·agent_service.py(스키마+프롬프트+예시), types.ts·useChatMessages.ts·AiChatPanel.tsx
- [x] 항공편 시각 기반 첫날·마지막날 반나절/귀국일 자동 처리 — 자동생성이 '오사카 3박4일'에서 말 안 한 마지막날(귀국일)을 교토로 꽉 채우던 문제. 근본 원인은 클라이언트가 airport 슬롯으로 첫날·마지막날을 구분하는데 챗봇 전송 시 slotType을 필터로 빼버려 ai-server에 귀국일 신호가 안 가던 것. TripConfig에 arrivalTime/departureTime(HH:mm) 입력 추가(TripSetupModal time input), chat·generate 페이로드로 첫날 arrival_time·마지막날 departure_time 전달. ai-server는 _format_day_plans·_format_day_cities에 가용시간 라벨을 붙이고 generate_prompt에 출국 시각 차등 규칙(11시 이전 빈배열/11~15시 1~2곳/15시+ 3~4곳) 추가, AGENT 프롬프트에 귀국일 _skip 매핑 지침 추가. 이른 출국 마지막날은 empty_dates 검증에서 제외해 502 방지. 파일: usePlanStore.ts·TripSetupModal.tsx·useChatMessages.ts·ai-proxy.dto.ts·models.py·prompts.py·chat_service.py·agent_service.py
- [x] 자동생성 하루 내 도시 전환 지원 — '3일차 교토에서 오후까지 보내고 오사카 복귀해 저녁·쇼핑'을 day_cities가 날짜당 도시 1개만 표현해 교토로 다 채우던 문제. day_cities 값에 화살표 다중 도시('교토→오사카') 허용(generate_full_itinerary 스키마·AGENT 프롬프트 매핑 지침). generate_prompt에 하루 내 도시 전환 규칙(시간 흐름순 배치 + 전환 교통거점 2개 + 장소별 city 명시), 출력 JSON places에 city 필드 추가. GeneratedPlace.city 모델 필드 추가. 클라이언트 resolve가 place.city 우선(화살표 dayCity는 첫 도시만 폴백) — 오사카 장소를 교토 좌표로 검색하던 오삽입 차단. 파일: models.py·prompts.py·generate_full_itinerary.py·agent_service.py·useChatMessages.ts
- [x] 챗봇 Agent 비용 절감(1차) — tool 판단 LLM을 gemini-2.5-flash → flash-lite 교체(입력 단가 약 1/3, multi-step일수록 절감 큼). tool 판단은 JSON 결정만이라 Lite로 충분, 답변은 Pro 유지로 체감 품질 보존. Lite로 낮춘 만큼 화살표 다도시·_skip 판단 안정성 위해 agent_tool_thinking_budget=512 추가(sort와 동일 방식). reply_llm(Pro) 변경 없음. 파일: config.py·agent_service.py. (남은 후보: Context Caching, Pro 답변 ToolMessage 평탄화)

## 2026-06-09 — 챗봇 버튼 보정 강화 + 말투 교체

- [x] 챗봇 [적용]/[생성] 버튼 미표시 보정 강화 + 말투 차분한 전문가로 교체 — Flash-Lite 전환(1a8d550) 후 Lite가 propose/generate tool 호출을 자주 빠뜨려 버튼이 안 뜨던 문제. 비용 유지 위해 정상 경로는 Lite 그대로 두고, 누락 보정 전용 force_llm만 Flash(agent_force_propose_model)로 분리 — 버튼 약속했는데 propose 빠진 드문 경우(_force_propose)에만 Flash 1회 추가 호출(정상 케이스 추가 호출 0). 동시에 AGENT_SYSTEM_PROMPT 어조를 '친한 선배(이모지·감탄 남발)'→'차분한 전문가'로 교체(응답 원칙·예시 응답 통일, 이모지 제거), 클라이언트 하드코딩 메시지(초기 인사·스타일 온보딩·빈날 힌트·능동 코칭)도 같은 톤으로 정렬. config.py·agent_service.py·useChatMessages.ts·AiChatPanel.tsx·coaching.ts. py_compile·eslint·tsc·code-reviewer 통과

## 2026-06-10 — 자동정렬 이동수단 배지 확장

- [x] 자동정렬 이동수단 배지 확장 (전철·기차·버스 추가) — 타임라인 이동 배지가 도보/차량만 구분하던 것을 전철·기차·버스까지 확장. 직선거리만으로는 교통수단을 알 수 없어, 이미 호출 중인 /ai/sort 응답에 구간별 transit_mode(도보/전철/버스/기차/차량)를 함께 반환하게 함 — 추가 LLM 호출 0회, Routes API 미사용(검토: Essentials 월 1만 무료지만 구간마다 호출되어 한도 소진 위험 → LLM 추정 채택). transit_mode는 '직전→이 장소' 구간 값, 첫 장소 null. 실제 노선 아닌 LLM 거리·도시 규모 추론이라 추정치(환승은 주 수단 하나로 표기). 서버: SortedPlace.transit_mode, sort_prompt 추정 규칙, VALID_TRANSIT_MODES 가드(허용값 밖이면 502 대신 None 보정). 클라: TransitMode 리터럴 유니온 타입, sort 응답 매핑 4곳 전달, PlaceItem이 nextPlace.transitMode로 배지 아이콘 표시(없으면 walkEstimate 폴백). code-reviewer 제안 반영해 string→리터럴 유니온으로 타입 정밀화. models.py·prompts.py·sort_service.py·usePlanStore.ts·PlaceItem.tsx·PlanContainer.tsx·ActionCard.tsx·useChatMessages.ts. py_compile·eslint·tsc·code-reviewer 통과

- [x] 여행 셋업 모달 검색결과 확대 + 커스텀 시간 입력 TimeField — 출발 공항 선택 시 작던 검색결과 영역을 max-h-40→max-h-72로 확대. 항공편 시각 입력을 native `<input type="time">`에서 디자인 정합 커스텀 TimeField로 교체 — 키보드 직접 입력("0930"·"오후 9:30"·"21:30" 관대 파싱)과 오전/오후·시·분 3열 드롭다운 선택 둘 다 지원, 내부 저장 포맷은 기존 "HH:mm"(24h) 유지(ai-server 가용시간 신호 호환). 모달 하단 위치라 overflow-y-auto 클리핑 피하려 드롭다운 위로 펼침. TimeField.tsx(신규)·TripSetupModal.tsx. eslint·tsc·build·code-reviewer 통과

- [x] 챗봇 자동생성 진행 막대 + 재생성 날짜 상대 라벨 — ① 챗봇 자동생성 진행 메시지에 채울 날짜 수 기준 프로그래스 바(N/M일 + %, 막대 시각화) 추가. Message에 progress{current,total} 필드, onProgress 시그니처에 progress 전달, AiChatPanel에서 isPending 메시지 아래 렌더, 완료·에러 시 progress 초기화. ② 특정 날짜만 다시 짤 때 dates.indexOf 절대 인덱스로 '4일차'만 떠 앞 일차 없이 홀로 보여 어색하던 라벨을, 첫날/마지막날은 상대 표현·중간날은 'N일차(MM/DD)' 날짜 병기로 교체(relativeDayLabel 헬퍼). 단일 날짜 재생성 안내 메시지도 상대 라벨 적용. types.ts·useChatMessages.ts·AiChatPanel.tsx. eslint·build·code-reviewer 통과

- [x] A1 예산 기반 가성비 코스 자동생성 — 셋업 모달에서 1인 예산(KRW)을 받아 자동생성이 그 안에 맞춰 일정을 구성하고, 초과 시 경고하는 마케팅 차별화 기능("50만원 도쿄 3일 코스"). TripSetupModal 공항 스텝에 예산 입력(만원 단위 프리셋 30/50/80/120 + 직접입력) 추가. ai-server generate_prompt에 예산 준수 원칙(예산 안에서 장소 등급·수 조절, 단 최소 장소 수·식당2·카페1은 유지, 불가피하면 초과한 채 생성) + budget_estimate(예상 총액·초과 여부) 출력. over_budget은 LLM 자기보고 대신 서버에서 실제 금액으로 재판정. PlanContainer가 생성 후 budget_estimate로 경고('예산보다 N만원 초과')/확인('예산 안에 맞췄어요') 스낵바. 0원 예산은 gt=0/Min(1)로 미설정과 동일 취급해 거부(falsy 체크 일관성). 챗봇 경로는 기존 estimate_budget(사후 추정)이 커버하므로 셋업 모달 진입점만 구현. 파일: models.py·prompts.py·chat_service.py·ai-proxy.dto.ts·usePlanStore.ts·TripSetupModal.tsx·PlanContainer.tsx. py_compile·eslint·tsc·build·code-reviewer 통과

- [x] 여행 셋업 모달 검색결과 잘림 + 시간 UI 가로폭/드롭다운 잘림 수정 — 직전 작업 후 여전히 깨지던 3건 후속 픽스. ① 검색결과가 좁게 잘리던 근본 원인은 본문 max-h-[440px] 고정으로 시간 섹션과 공간 경합 → 모달 max-h-[88vh] + 본문 flex-1 min-h-0으로 본문 전체 스크롤화해 검색결과가 제 높이(max-h-72) 확보. ② TimeField가 가로로 길어 보이던 것은 두 필드 가로 배치 → 세로 스택 + 각 필드 라벨(w-24 좌측 고정)·입력칸 한 줄 구성으로 변경. ③ 드롭다운이 모달 overflow-y-auto 경계에서 잘려 안 보이던 것을 absolute→인라인(일반 흐름) 전환으로 해결(본문 스크롤이 자연 처리), 선택값 강조도 파란 배경으로 통일. TripSetupModal.tsx·TimeField.tsx. eslint·build·code-reviewer 통과

## 2026-06-11 — 정렬 품질 복원 + 자동생성 날짜-장소 결합 수정

- [x] 자동정렬 이동수단 추정 경량 함수 분리 — 정렬 품질 복원. 직전(331fb69) 이동수단 배지 추가에서 정렬 LLM 호출에 transit_mode 추정을 얹은 게 thinking_budget(512) 안에서 동선 최적화 추론을 분산시켜 정렬(이동거점) 품질을 떨어뜨림. transit_mode를 sort_prompt에서 제거하고, 정렬 확정 후 좌표만 넘겨 이동수단만 추정하는 별도 경량 호출(transit_service.py·gemini-2.5-flash·timeout30s·thinking256)로 분리. 핵심 계약: 클라이언트·NestJS는 여전히 /api/sort 응답에서 transit_mode를 받음 — 분리는 ai-server 내부에서만, SortResponse 스키마 불변. 이동수단 추정 실패(타임아웃·429·형식오류)는 빈 맵 반환으로 흡수해 정렬을 절대 안 깨뜨림(배지 누락은 사소, 정렬 유실은 손해 큼). 비용: 정렬당 LLM 1회 추가(에이전트 아닌 경량 단일 호출 — 4박5일 한번 정렬 ~25원, 분리 순증 +8원/정렬). config.py·core/prompts.py·services/transit_service.py(신규)·services/sort_service.py. py_compile·code-reviewer 통과(미사용 HTTPException import 제거 반영)
- [x] 챗봇 자동생성 날짜-장소 결합 소실 버그 수정 — 챗봇이 "1일차에 오사카 성"을 알아도 must_visit(날짜 없음)+day_cities(도시만)로 분해돼 날짜-장소 결합이 소실, 같은 도시(오사카)가 여러 날이면 LLM이 엉뚱한 날(4일차)에 배치하던 문제. day_cities 값에 그 날 지정 장소를 괄호로 싣도록 변경("오사카 (오사카 성, 우메다 공중정원)"). generate_full_itinerary tool 스키마(day_cities 괄호 규칙 + must_visit 역할 분리 설명), generate_prompt 규칙 10-2(괄호 장소=그 날 강제 배치, 다른 날로 안 미룸) 추가. 클라 useChatMessages.ts resolve 폴백에서 괄호 제거(split('(')[0])해 "오사카 (오사카 성)"이 geocode로 안 새게 방어. must_visit은 '도시만 알고 날짜는 맡기는' 장소용으로 역할 분리. 데이터 흐름 불변(day_cities는 여전히 dict[str,str], _skip 정확비교·_format_day_cities·skip_dates 영향 없음). generate_full_itinerary.py·core/prompts.py·useChatMessages.ts. py_compile·eslint·code-reviewer 통과
- [x] 여행 셋업 차량 이용 토글 + 항공편 시각 24시간제 전환 — ① TripConfig.useCar(기본 true) 토글을 셋업 모달 공항 스텝에 추가. off면 /ai/sort 호출 5곳(PlanContainer 2·ActionCard 2·useChatMessages 1, 호출 시점 getState로 최신값)이 use_car:false 전달 → NestJS SortRequest DTO(whitelist 잘림 방지) → ai-server SortRequest(use_car:bool=True) → transit_service가 프롬프트에 NO_CAR_RULE 주입 + 응답 검증에서도 '차량' 제외(None 보정, LLM이 제약 무시해도 배지만 누락). PlaceItem 거리 폴백 배지(>2km)도 useCar=false면 '차로 이동'→'대중교통 이동'(Bus 아이콘). 뚜벅이 여행에 차량 이동 안내가 나가던 문제 해결. ② TimeField를 오전/오후+1~12시 3열 → 0~23시 2열 24시간제로 전환(표시도 "21:30"), 저장 포맷 "HH:mm" 동일·12시간제 타이핑("오후 9:30")은 계속 관대 해석. usePlanStore.ts·TripSetupModal.tsx·TimeField.tsx·PlaceItem.tsx·PlanContainer.tsx·ActionCard.tsx·useChatMessages.ts·ai-proxy.dto.ts·models.py·prompts.py·sort_service.py·transit_service.py. py_compile·eslint·tsc·build×2·code-reviewer 통과
- [x] 챗봇 UX 버그 4건 수정 (코드 점검 체크리스트 상위 버그) — ① 새로고침 후 '생성 중' 고착: sessionStorage가 isPending·progress를 그대로 저장해 복원 시 죽은 작업의 타이핑 점·진행 막대가 영구 표시 → 복원 시 pending 메시지를 중단 안내로 치환 ② 자동생성 취소 거짓말: 입력창 X가 abortRef만 끊는데 runGenerate는 컨트롤러 미연결이라 UI만 풀리고 백그라운드 장소 추가·정렬이 계속됨 → AbortController 연결 + runFullGenerate(signal) 전파(generate/resolve/sort axios signal, day·place·transit 루프 abort 체크, 취소 요청은 totalFailed 미집계), 취소 시 '지금까지 N개 남음' 안내. cancel()은 abort만 보내고 loading 정리는 작업 finally에 위임(취소 직후 동시 요청 차단) ③ reset이 스트림 미중단: 초기화 후 SSE 콜백이 새 대화 인사말에 이전 답변·취소표시를 덧붙임 → reset에서 abort + epochRef(대화 세대) 가드로 세대 불일치 시 setMessages 차단(SSE 루프 버퍼 잔여 청크 포함), finally abortRef 정리는 소유 컨트롤러일 때만 ④ 스트리밍 스크롤 강탈: 토큰마다 scrollIntoView로 위로 올려 읽는 중에도 강제 하단 이동 → onScroll로 stickToBottomRef(바닥 80px 이내) 추적, 바닥 근처일 때만 follow(스트리밍 중 'auto'·평시 'smooth'), 사용자 발신 시 강제 follow. AiChatPanel.tsx·useChatMessages.ts. eslint·build·code-reviewer 통과(버퍼 청크 epoch 창 제안 반영)
- [x] 자동생성 502 (프록시 30초 타임아웃) 수정 — POST /api/ai/generate가 timeout of 30000ms exceeded로 BadGateway. 근본 원인은 NestJS 프록시 HttpModule.register({timeout:30_000}) 기본값과 ai-server llm_timeout_generate=60의 불일치 — forwardGenerate가 per-request timeout을 안 줘 30초 기본값이 적용돼, 다날짜 일정 생성이 30초 넘으면 ai-server 정상 작업 중에도 프록시가 먼저 끊음. 빌드 통과·빠른 호출 멀쩡하나 생성 30초 초과 시 항상 터지는 잠복 버그. forwardGenerate에 timeout 65초(ai-server 상한 60+네트워크 여유 5) 명시. 같은 30초 기본값 버그를 pipeStreamChat이 이미 timeout:0으로 잡았던 패턴(2회째)이라 nestjs.md에 '프록시 HttpModule 타임아웃은 다운스트림 상한과 맞춘다' 규칙 추가. server/src/ai-proxy/ai-proxy.service.ts·nestjs.md. eslint·build 통과

## 메모

- 세션 관리 rules: `.claude/rules/common/session.md`
- 완료 로그: `.claude/logs/{YYYY-MM-DD}.json`
- Gmail / Google Calendar MCP 비활성화 검토 필요 (불필요한 컨텍스트 소비)

## 2026-05-18 코드 리뷰 Findings

### 높음 — 수정 필요

1. **ActionCard 정렬 실패 UI 버그** (`AiChatPanel.tsx` line 104, 111)
   - `setSortFailed(true)` 직후 `if (added > 0)` 분기에서 이전 렌더의 `sortFailed=false`를 보고 성공 토스트 + `onDone()` 호출 → 카드 언마운트 → 재정렬 UI 사라짐
   - 수정: `setSortFailed` 대신 로컬 변수로 실패 여부를 추적하고 `onDone` 호출 조건에 반영

2. ✅ (해결 확인 2026-11-28) **INTERNAL_SECRET fail-fast 없음** (`config.py` line 6, `main.py` line 35, `ai-proxy.service.ts` line 20)
   - `INTERNAL_SECRET`이 비어 있으면 Nest도 헤더 안 보내고, ai-server도 검증 건너뜀 → 운영 env 하나 빠지면 ai-server 다시 공개 상태
   - 수정: production에서 `INTERNAL_SECRET` 미설정 시 서버 시작 실패 처리

### 중간 — 개선 권장

3. ✅ (2026-11-28 해결 — X-Client-IP) **rate limit IP 오동작** (`main.py` line 22, `chat.py` line 12)
   - Nest 프록시를 거치면 ai-server가 Nest 서버 IP 하나만 봄 → 사용자별 제한이 아닌 서비스 전체 공용 20/min, 5/min 동작
   - 수정: Nest `/ai/*`에 `@Throttle` 사용자 기준 제한 추가, ai-server rate limit은 내부 보호용으로만 유지

4. ✅ (해결 확인 2026-11-28) **자동생성 후 정렬 시 슬롯 위치 깨짐** (`PlanContainer.tsx` line 400)
   - `existing?.places.filter((p) => p.slotType)`로 모든 호텔/공항을 앞에 몰아넣어 체크아웃/도착 슬롯도 생성 장소 앞에 붙음
   - 수정: `handleSort`처럼 first/last normal 기준으로 before/after 슬롯 분리

### 낮음 — 환경 정비

5. ✅ (해결 확인 2026-11-28) **pytest 실행 환경 미정비** (`test_chat_service.py` line 3, `requirements.txt` line 1)
   - ai-server `.venv`에 pytest 없음 → 테스트 실행 안 됨
   - 수정: `requirements.txt`에 `pytest` dev dependency 추가 또는 별도 `requirements-dev.txt`

### 확인된 통과 항목
- `server/src/chat/chat-room.service.spec.ts` Jest 테스트: 통과
- `server` build: 통과
- `client` build: 통과
