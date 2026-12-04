# 챗봇 회귀 평가

모델·프롬프트를 바꿀 때 챗봇 품질을 숫자로 비교한다. LLM 심판 없이 **코드로 채점**한다(TREK류 결정적 평가).
실제 Gemini를 부르므로 **과금된다** — CI에서는 돌리지 않고, 채점 로직만 `tests/test_eval_checks.py`가 검사한다.

## 실행 (ai-server/에서, `GEMINI_API_KEY` 필요)

```bash
python evals/run_eval.py --record                        # 1) 첫 실행 — 외부 조회 tool 결과를 recordings/에 녹화
python evals/run_eval.py --replay --out evals/results.json   # 2) 이후 — 녹화를 재생해 Places·날씨 조회 없이 LLM만 비교
python evals/run_eval.py --replay --reply-model gemini-3.5-flash-lite --out evals/results-lite.json  # 모델 비교
python evals/run_eval.py --replay --cases food_nearby_places_given   # 일부 문항만
```

- `--record`·기본(live)은 tool도 실제로 실행한다 — 로컬 Nest(`NEST_URL`)와 Google 키가 있어야 장소 검색이 된다
- `--replay`에서 녹화에 없는 tool 호출은 "녹화 없음"으로 실패한다. 프롬프트를 바꿔 tool 호출이 달라졌다면 해당 문항만 `--record`로 다시 녹화한다
- 녹화(`recordings/`)는 커밋해 기준선으로 공유한다. 결과(`results*.json`)는 gitignore

## 비용 (실행당)

문항 49개 × 한 턴. 답변 모델(gemini-3.8-flash, 입력 약 1만·출력 약 1천 토큰) 기준 1월 정가로 약 **$1.1**, 연말 할인가로 약 $0.6.
`--record`는 장소 검색(Places Nearby, $35/1천 건)이 문항당 0~2건 더 든다. 실행 끝에 토큰으로 계산한 추정 비용을 출력한다(단가는 `run_eval.PRICES`).

## 질문 해석 유연성 (`flex_*` 19문항)

반말·오타, 앞 대화를 가리키는 말('거기', '그거 말고'), 한 문장 두 요청, 정정, 짧은 수락·거절, 잡담, 여행 스타일이
단순 질문을 추천으로 바꾸는지를 본다. 운영 대화 원문을 보지 않고 만든 합성 문항이다. tool 판단 모델 비교:

```bash
python evals/run_eval.py --replay --out evals/results.json                                   # 기준선
python evals/run_eval.py --replay --tool-model gemini-3.5-flash-lite --out evals/results-tool35.json
```

### 기록 (49문항, 답변 gemini-3.8-flash)

| 날짜 | tool 판단 모델 | 통과 | 문항당 추정 비용 |
|---|---|---|---|
| 2026-12-04 | 2.5-flash-lite (temperature 0.2) | 33/49 | $0.012 |
| 2026-12-04 | 3.5-flash-lite + 날짜별 도시 목록 형식 + 검색 먼저·1~2번 규칙 | 47/49 | $0.017 |

## 문항 추가

`cases.json`에 항목을 더한다. 요청 필드(`message`·`city`·`day_plans`·`history`·`center_lat/lng` …)는 `core.models.ChatRequest`와 같고,
`expect`가 채점 기준이다 — `action_type`(add·replace·generate·none, 여러 개면 목록), `must_call_tools`, `must_not_call_tools`,
`must_not_mention`(이미 일정에 있는 장소 — 재추천 금지), `reply_min_chars` 등. 형식 오류는 실행 전에 `validate_case`가 잡는다.
운영 턴 기록(agent_traces)이 쌓이면 실제 질문으로 바꿔 넣는다.

## 결과 해석

- 통과율이 떨어진 문항부터 `failures`를 본다 — 어떤 기대 조건이 깨졌는지 문장으로 나온다
- 모델 비교는 **통과율·토큰·추정 비용·지연**을 같이 본다. 통과율이 같으면 싼 쪽, 떨어지면 떨어진 문항 유형을 확인한다
- 답변 품질(문장)은 채점하지 않는다 — 버튼·tool·재추천 같은 구조적 정확성만 본다
