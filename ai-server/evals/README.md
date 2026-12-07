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
- `--replay`는 검색어·날짜처럼 인자가 조금 달라도 같은 tool의 가장 가까운 녹화를 돌려준다(결과의 `loose_replays`) — tool 판단 모델이 실행마다 검색어를 다르게 써서, 정확 일치만 받으면 3분의 1이 모델과 무관하게 떨어진다
- 그 tool의 녹화가 아예 없는 호출만 "녹화 없음"으로 실패한다. 프롬프트를 바꿔 부르는 tool이 달라졌다면 해당 문항만 `--record`로 다시 녹화한다
- 같은 코드도 실행마다 2~3문항은 오간다(생성 문항에서 tool을 안 부르는 턴 등) — 3문항 이내 차이는 한 번 실행으로 판단하지 말고 `--repeat`로 확인한다

## 반복 실행 분류 (`--repeat N`)

```bash
python evals/run_eval.py --replay --repeat 3 --out evals/results.json
python evals/run_eval.py --replay --repeat 3 --cases flex_casual_typo_lunch,flex_followup_not_that   # 오가는 문항만
```

문항마다 N번 돌려 셋으로 나눈다(EnvOpt, arXiv 2611.41901의 과제 분류를 평가에 옮긴 것). 결과 JSON의 `stability`에 문항별 통과 횟수·실패 사유 횟수가 남는다.

| 분류 | 뜻 | 할 일 |
|---|---|---|
| 항상 실패 | 프롬프트·코드 문제이거나 문항이 깨졌다 | 실패 사유가 매번 같으면 원인부터 고친다 |
| 가끔 통과 | 개선 여지가 있는 문항 | 모델·프롬프트 비교는 이 묶음의 통과 횟수로 본다 |
| 항상 통과 | 비교에 정보가 없다 | 그대로 둔다(회귀 감시용) |

- 비용은 N배다. 위 요약의 통과율·토큰·비용은 모든 실행을 합친 값(문항 수 × N)
- `--record`와는 같이 못 쓴다 — 녹화가 마지막 실행으로 덮어써진다. 녹화 후 `--replay`로 반복한다
- 녹화(`recordings/`)는 커밋해 기준선으로 공유한다. 결과(`results*.json`)는 gitignore

## 비용 (실행당)

문항 49개 × 한 턴. 답변 모델(gemini-3.8-flash, 입력 약 3만·출력 약 500 토큰) 기준 1월 정가로 약 **$1.1**, 연말 할인가로 약 $0.6.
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

53문항(재생, 가까운 녹화 허용): 2026-12-07 제안 검사(`proposal_check`) 전 48/53 · 후 45/53 — 갈린 문항은 생성·날씨 등 제안 검사와 무관한 유형이고 다시 돌리면 뒤집혀 편차로 봤다.
같은 날 `must_not_propose`를 정확 일치로 바꿨다 — 위 두 결과를 다시 채점하면 50/53 · 47/53. 이후 기록은 이 기준이다.

`--repeat 3`(53문항 × 3, 2026-12-07): 147/159, 항상 실패 0 · 가끔 통과 9 · 항상 통과 44. 한 번 실행에서 평균 4문항이 떨어지지만 매번 다른 문항이다.
실행당 입력 약 3만·출력 약 500 토큰(전체 합 $2.87, 캐시 할인 미반영). 가끔 통과 9문항의 원인:
답변은 "빼 드릴게요"라 하는데 tool을 안 불러 버튼이 없음(삭제 3회, 추가 2회) · 화면에 준 근처 장소 대신 새로 검색(`food_nearby_places_given`, 따로 2번 더 돌리면 0/2) ·
같은 tool 반복으로 `max_steps`(1회) · 일시적 응답 실패(1회) · 재생 녹화에 `get_weather`가 없음(`weather_rain_indoor_suggest`, 평가 쪽 문제 — `--record` 다시)

## 문항 추가

`cases.json`에 항목을 더한다. 요청 필드(`message`·`city`·`day_plans`·`history`·`center_lat/lng` …)는 `core.models.ChatRequest`와 같고,
`expect`가 채점 기준이다 — `action_type`(add·replace·generate·none, 여러 개면 목록), `must_call_tools`, `must_not_call_tools`,
`must_not_mention`(답변·버튼 어디에도 나오면 안 되는 장소), `must_not_propose`(이미 일정에 있는 장소 — 버튼에 정확히 같은 이름이 다시 나오면 실패, 챗봇 제안 검사와 같은 기준), `reply_min_chars` 등. 형식 오류는 실행 전에 `validate_case`가 잡는다.
운영 턴 기록(agent_traces)이 쌓이면 실제 질문으로 바꿔 넣는다.

## 결과 해석

- 통과율이 떨어진 문항부터 `failures`를 본다 — 어떤 기대 조건이 깨졌는지 문장으로 나온다
- 모델 비교는 **통과율·토큰·추정 비용·지연**을 같이 본다. 통과율이 같으면 싼 쪽, 떨어지면 떨어진 문항 유형을 확인한다
- 답변 품질(문장)은 채점하지 않는다 — 버튼·tool·재추천 같은 구조적 정확성만 본다
