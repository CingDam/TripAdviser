# pytest 테스트 규칙 (ai-server)

판단 기준·우선순위·변이 테스트는 `common/testing.md`를 따른다. 여기는 pytest 작성 패턴만 둔다.

`pytest`로 작성하고 `tests/`에 둔다. 의존성은 **`requirements.txt`에 포함**한다 —
로컬 venv에만 설치하면 CI에서 실행할 수 없다.

### LLM 호출은 테스트하지 않는다

Gemini 응답은 비결정적이라 `assert`로 고정할 수 없고, CI에서 실제 호출하면 과금된다.
**응답을 고정값으로 모킹하고, 그 응답을 신뢰하지 않고 걸러내는 가드레일만** 검증한다.

관심사는 정렬 품질이 아니라 **"AI가 이상한 걸 뱉었을 때 사용자 데이터가 유실되지 않는가"**다.

| 환각 유형 | 기대 동작 |
|---|---|
| 입력에 없는 place_id 생성 | 502 거부 |
| 같은 장소 중복 반환 | 502 거부 |
| 장소 누락 | 502 거부 (사용자 입력 유실 방지) |
| 허용 밖 time_slot | 502 거부 |
| JSON 아닌 응답 | 502 (500으로 새면 안 됨) |

### 외부 네트워크는 conftest가 차단한다

모킹이 어긋나면 조용히 실제 API로 나가 과금되고, CI에서는 인증 오류로 실패해
진짜 원인(모킹 누락)을 가린다. `tests/conftest.py`의 `block_external_network`
fixture가 외부 연결을 막아 즉시 드러낸다.

```
RuntimeError: 테스트에서 외부 네트워크 호출 발생(generativelanguage.googleapis.com)
```

이 오류가 나면 네트워크 문제가 아니라 **모킹이 빠진 것**이다.

```python
# X — 인스턴스 패치는 빗나간다. __or__는 클래스에 정의돼 있어 실제 Gemini를 호출한다
patch.object(sort_service.sort_prompt, "__or__", return_value=chain)

# O — 클래스에 패치해야 파이프 연산이 가짜 체인을 반환한다
patch.object(type(sort_service.sort_prompt), "__or__", return_value=chain)
```

### 테스트 부트스트랩은 `settings` 규칙의 예외

`config.py`는 import 시점에 `settings = Settings()`를 실행하고 `gemini_api_key`는
기본값 없는 필수 필드라, `.env`가 없는 CI에서는 **collection 단계에서** 죽는다.
`conftest.py`에서만 `os.environ` 직접 조작을 허용한다 (`Settings()`보다 먼저
실행돼야 해서 `settings` 경유가 불가능하다).

`gemini_api_key`에 기본값을 주는 방식은 쓰지 않는다 — 운영에서 키 누락을 조용히 삼킨다.

---
