# 하네스 워크플로 규칙

메인 세션이 오케스트레이터다. 요청 유형에 따라 agent·skill로 위임하고, hooks가 자동 감독한다.
(CLAUDE.md의 `## Harness Workflow`는 이 파일의 한 줄 요약이다)

## 위임 라우팅

| 트리거 | 위임 대상 | 종류 | 위치 |
|---|---|---|---|
| "OO CRUD 만들어줘", 새 도메인 추가 (도메인명·컬럼·권한을 먼저 사용자에게 확인해 넘긴다 — agent는 질문할 수 없다) | `crud-builder` | agent | `.claude/agents/` |
| 코드 수정 완료 직후, "리뷰해줘", 커밋·push 직전 | `code-reviewer` | agent | `.claude/agents/` |
| 화면 디자인 새로 만들기·바꾸기 (방향·기준, 가장 먼저) | `planit-modern-design` | skill | `.claude/skills/` |
| 버튼·모달·드래그 등 움직임과 마감 | `emil-design-eng` | skill | `.claude/skills/` (외부) |
| 디자인 점검, 남은 AI 티 찾기 | `impeccable` (`audit`) | skill | `.claude/skills/` (외부, 자동 훅 미사용) |
| 작업 완료 (커밋 직전 로그 기록) | `session-log` | skill | `.claude/skills/` |
| 같은 오류 두 번째, 원인 모를 오류·로그, 배포 후 장애 로그 | `common/troubleshoot.md` (증상 색인) | rules | 오류 문자열로 grep → 볼 곳 Read |

## 원칙

- agent/skill은 `rules/`를 **참조**한다 — 규칙 원문은 rules에만 두고 중복 서술하지 않는다 (`gc.md`)
- 테스트는 `common/testing.md`(판단 기준) + `server/testing-jest.md`·`ai-server/testing-pytest.md`(작성 패턴) 참조
- `.claude/rules/`는 자동 로드되지 않는다. 필요할 때 Read로 직접 열어야 컨텍스트에 들어온다 — 폴더 위치(common/·frontend/ 등)는 로드 비용과 무관하다
- 작업 시작 때만 읽지 않는다 — 막히면 그 순간 `troubleshoot.md`로 다시 찾는다. 처음 읽은 규칙만으로는 중간에 생긴 문제를 못 잡는다
- 실제로 참고한 rules 절은 커밋 트레일러 `Rules-Used:`로 남긴다(`git-workflow.md`) — 자주 쓰이는 규칙과 안 쓰이는 규칙을 가려 정리하는 근거

## 자동 감독 (settings.json hooks)

| 시점 | 동작 |
|---|---|
| PostToolUse (Edit·Write) | 변경 파일에 tsc·eslint(client) / py_compile(ai-server) 자동 실행 |
| PreToolUse (Bash) | 소스 디렉토리·`.env` 삭제, main force push 차단 |
| Stop | `check_log.py`로 로그 누락(console.log 등) 점검 |

## 표준 흐름

```
코드 수정 → 테스트 추가·실행 → code-reviewer → 통과 → session-log → commit
                                              └→ GC 점검
```

### 테스트 단계 판단

모든 수정에 테스트를 요구하지 않는다. `testing.md`의 우선순위 표로 판단한다.

| 수정 내용 | 테스트 |
|---|---|
| 소유권·권한 검사, 트랜잭션 쓰기, 외부 응답 검증 | **필수** |
| 서비스 레이어 비즈니스 로직 추가·변경 | 필수 |
| UI·스타일, 문서, 설정 | 불필요 |
| 기존 테스트가 있는 파일 수정 | 기존 테스트 실행은 필수 |

테스트를 생략했다면 **왜 생략했는지 사용자에게 한 줄로 보고**한다. 조용히 넘어가지 않는다.

## GC 발동 타이밍

GC(`gc.md`)는 **작업 사이클이 끝났을 때(code-reviewer 통과 직후)만** 발동한다.
코딩 중간에는 발동하지 않는다 — 작업 몰입을 끊지 않기 위해서다.
