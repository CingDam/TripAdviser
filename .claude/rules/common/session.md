# 세션 관리 규칙

작업 진행 상황을 세션 간에 인수인계하기 위한 구조다.
두 파일을 항상 최신 상태로 유지한다.

```
.claude/WORKLOG.md          현재 세션 — 기능 목록 + 진행 상태
.claude/logs/{YYYY-MM-DD}.json   완료된 작업 로그 (날짜별 누적)
```

---

## 세션 시작 시 필수 절차

새 세션(대화)이 시작되거나 첫 작업 요청이 들어오면 **반드시 아래 순서대로** 컨텍스트를 복원한다.
사용자에게 확인을 요청하지 않는다. 작업 응답 전에 완료해야 한다.

```
1. WORKLOG.md 읽기 → 진행 중([~]) 또는 대기([]) 항목 파악
2. .claude/logs/ 디렉터리에서 가장 최근 날짜의 JSON 파일 읽기
   → 마지막으로 완료된 작업과 변경 파일 파악
3. 두 파일을 종합해 현재 상태를 내부적으로 정리한 뒤 작업 시작
4. git pull — 오늘 첫 세션이면 실행 (git-workflow.md 참조)
```

---

## WORKLOG.md 관리

### 언제 업데이트하나

| 시점 | 동작 |
|---|---|
| 새 세션 시작 시 | WORKLOG.md가 없으면 생성, 있으면 이전 상태 이어받기 |
| 작업 착수 시 | 해당 항목 상태를 `[ ]` → `[~]` (진행 중)으로 변경 |
| 작업 완료 시 | 상태를 `[~]` → `[x]` (완료)로 변경 + JSON 로그 기록 |
| 새 작업 추가 시 | 목록에 `[ ]`로 추가 |

### 파일 형식

```markdown
# Work Log

> 세션 시작: {날짜}
> 마지막 업데이트: {날짜 + 시간}

## 기능 목록

- [x] 완료된 작업
- [~] 진행 중인 작업
- [ ] 대기 중인 작업

## 메모

세션 간 인수인계가 필요한 컨텍스트, 결정 사항, 블로커 등을 기록한다.
```

---

## JSON 로그 기록

작업 하나가 완료될 때마다 `.claude/logs/{YYYY-MM-DD}.json`에 추가한다.
파일이 없으면 새로 생성, 있으면 `tasks` 배열에 추가한다.

### 파일 형식

```json
{
  "date": "YYYY-MM-DD",
  "tasks": [
    {
      "id": "snake_case_task_id",
      "title": "작업 제목 (한국어)",
      "status": "completed",
      "area": "frontend | backend | ai-server | infra | docs",
      "files_changed": [
        "client/src/components/foo/Bar.tsx",
        "server/src/plan/plan.service.ts"
      ],
      "summary": "무엇을 왜 변경했는지 한두 줄로 요약",
      "rules_used": ["ai-server/python.md#서명", "common/troubleshoot.md"],
      "completed_at": "HH:MM"  // 시스템 현재 시각 — PowerShell: (Get-Date).ToString('HH:mm')
    }
  ]
}
```

### 필드 기준

| 필드 | 작성 기준 |
|---|---|
| `id` | 작업 내용을 한눈에 알 수 있는 snake_case (예: `add_plan_crud`, `fix_dark_mode`) |
| `area` | 주로 변경된 레이어 — 둘 이상이면 가장 비중 높은 쪽 |
| `files_changed` | 실제로 수정·생성한 파일만. 읽기만 한 파일 제외 |
| `summary` | "무엇을" + "왜" 두 정보를 포함. git 커밋 메시지 수준으로 |
| `rules_used` | 실제로 판단에 쓴 rules 절만(`파일#절`). 없으면 빈 배열. 커밋 `Rules-Used:` 트레일러와 같은 값 (`git-workflow.md`) |
| `completed_at` | 시스템 현재 시각 HH:MM — `(Get-Date).ToString('HH:mm')`으로 조회 후 기록 |

---

## 작업 완료 시 필수 절차

코드 수정이 끝났다고 판단되는 즉시 아래 순서를 **반드시 자동으로** 실행한다.
**"로그 작성할까요?", "기록할게요" 등 사용자에게 묻거나 안내하지 않는다. 그냥 한다.**
사용자가 "로그 작성해줘"라고 요청하는 일이 없어야 한다 — 요청이 필요했다면 규칙을 어긴 것이다.
로그 기록은 작업의 마지막 단계이며 사용자 응답 전에 완료되어야 한다.

```
1. WORKLOG.md 열기 → 해당 항목 [~] → [x] + 마지막 업데이트 시각 갱신
2. .claude/logs/{오늘날짜}.json 열기 → tasks 배열에 항목 추가
   (파일 없으면 새로 생성)
3. git commit — 코드 변경 커밋에 .claude/WORKLOG.md를 반드시 함께 스테이징한다
   커밋 메시지: 코드 변경이 있으면 해당 내용으로, 없으면 "chore: 세션 로그 업데이트 (YYYY-MM-DD)"
```

이 절차를 생략하면 세션 간 인수인계가 불가능하다.

> push는 그날 계획한 작업이 **모두 끝난 뒤** 한 번만 실행한다 (git-workflow.md 참조).

## 기타 규칙

- WORKLOG.md는 항상 `.claude/` 루트에 둔다 — 프로젝트 루트 아님
- JSON 로그는 날짜별 파일로 분리한다 — 하나의 파일에 모두 쌓지 않음
- 최근 로그는 `.claude/logs/` 내에서 파일명(날짜) 기준 가장 최신 것을 읽는다
