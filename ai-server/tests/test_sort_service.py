"""sort_service 가드레일 테스트 — LLM 환각으로부터 사용자 입력을 지키는 검증 로직

LLM 호출 자체(_llm)는 비결정적이라 테스트하지 않는다. 대신 응답을 고정값으로
모킹하고, 그 응답을 신뢰하지 않고 걸러내는 가드레일만 검증한다.
정렬 품질이 아니라 "AI가 이상한 걸 뱉었을 때 사용자 데이터가 유실되지 않는가"가 관심사다.
"""
import json
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from langchain_core.messages import AIMessage

from core.models import Place, Location, SortRequest
from services import sort_service
from services.sort_service import _extract_json, sort_places


def make_place(place_id: str, name: str = "장소") -> Place:
    return Place(
        place_id=place_id,
        name=name,
        formatted_address="주소",
        location=Location(lat=35.6, lng=139.7),
        types=["tourist_attraction"],
    )


def llm_returning(payload: object, as_blocks: bool = False) -> AsyncMock:
    """chain.ainvoke가 주어진 payload를 담은 AIMessage를 반환하도록 흉내낸다.

    as_blocks=True면 Gemini 3·서명 포함 응답처럼 content를 블록 목록으로 준다
    (langchain-google-genai 4.x는 이 경우 문자열 대신 블록 목록을 돌려준다)
    """
    raw = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)
    if as_blocks:
        half = len(raw) // 2
        content: str | list[dict[str, object]] = [
            {"type": "thinking", "thinking": "내부 추론 — 답에 섞이면 안 된다"},
            {"type": "text", "text": raw[:half], "extras": {"signature": "c2ln"}},
            {"type": "text", "text": raw[half:]},
        ]
    else:
        content = raw
    return AsyncMock(return_value=AIMessage(content=content))


# ── _extract_json ────────────────────────────────────────────────────────────
# chat_service와 동일한 3단계 파싱이지만 별도 구현이라 각각 검증한다

class TestExtractJson:
    def test_pure_json(self):
        assert _extract_json('{"a": 1}') == {"a": 1}

    def test_code_fence(self):
        assert _extract_json('```json\n{"a": 1}\n```') == {"a": 1}

    def test_mixed_text(self):
        assert _extract_json('설명\n{"a": 1}\n끝') == {"a": 1}

    def test_raises_on_no_json(self):
        with pytest.raises(json.JSONDecodeError):
            _extract_json("JSON 없음")


# ── 가드레일 ─────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
class TestSortGuardrails:
    """LLM이 잘못된 응답을 줬을 때 502로 거부하는지 확인한다.

    transit_service는 정렬과 무관한 별도 호출이므로 전체 모킹한다.
    """

    async def _run(self, llm_payload: object, places: list[Place], as_blocks: bool = False):
        # sort_places는 `sort_prompt | _llm`으로 체인을 만든다.
        # __or__는 인스턴스가 아니라 ChatPromptTemplate 클래스에 정의돼 있어
        # patch.object(sort_prompt, "__or__")로는 가로채지 못하고 실제 Gemini를 호출한다.
        # 클래스 자체에 패치해야 파이프 연산이 가짜 체인을 반환한다
        chain = type("Chain", (), {"ainvoke": llm_returning(llm_payload, as_blocks)})()
        with patch.object(type(sort_service.sort_prompt), "__or__",
                          return_value=chain), \
             patch.object(sort_service, "infer_transit_modes",
                          AsyncMock(return_value={})), \
             patch.object(sort_service, "fetch_opening_hours",
                          AsyncMock(return_value={})):
            return await sort_places(SortRequest(places=places, date="2026-01-01"))

    async def test_valid_response_passes(self):
        places = [make_place("ChIJaaaaaaaaaa"), make_place("ChIJbbbbbbbbbb")]
        result = await self._run(
            {"places": [
                {"place_id": "ChIJaaaaaaaaaa", "time_slot": "오전"},
                {"place_id": "ChIJbbbbbbbbbb", "time_slot": "오후"},
            ]},
            places,
        )
        assert [sp.place.place_id for sp in result.places] == [
            "ChIJaaaaaaaaaa", "ChIJbbbbbbbbbb",
        ]
        assert result.places[0].time_slot == "오전"

    async def test_block_content_response_passes(self):
        """content가 블록 목록이어도(Gemini 3·서명 포함) 글자만 이어 붙여 파싱한다 — thinking은 제외"""
        places = [make_place("ChIJaaaaaaaaaa"), make_place("ChIJbbbbbbbbbb")]
        result = await self._run(
            {"places": [
                {"place_id": "ChIJaaaaaaaaaa", "time_slot": "오전"},
                {"place_id": "ChIJbbbbbbbbbb", "time_slot": "오후"},
            ]},
            places,
            as_blocks=True,
        )
        assert [sp.place.place_id for sp in result.places] == [
            "ChIJaaaaaaaaaa", "ChIJbbbbbbbbbb",
        ]

    async def test_unknown_place_id_rejected(self):
        """LLM이 입력에 없는 장소를 만들어내면 거부 — 환각 장소가 일정에 들어가면 안 된다"""
        places = [make_place("ChIJaaaaaaaaaa")]
        with pytest.raises(HTTPException) as exc:
            await self._run(
                {"places": [{"place_id": "ChIJzzzzzzzzzz", "time_slot": "오전"}]},
                places,
            )
        assert exc.value.status_code == 502
        assert "알 수 없는 place_id" in exc.value.detail

    async def test_duplicate_place_id_rejected(self):
        places = [make_place("ChIJaaaaaaaaaa"), make_place("ChIJbbbbbbbbbb")]
        with pytest.raises(HTTPException) as exc:
            await self._run(
                {"places": [
                    {"place_id": "ChIJaaaaaaaaaa", "time_slot": "오전"},
                    {"place_id": "ChIJaaaaaaaaaa", "time_slot": "오후"},
                ]},
                places,
            )
        assert exc.value.status_code == 502
        assert "중복" in exc.value.detail

    async def test_missing_place_rejected(self):
        """LLM이 장소를 누락하면 거부 — 사용자가 추가한 장소가 조용히 사라지면 안 된다"""
        places = [make_place("ChIJaaaaaaaaaa"), make_place("ChIJbbbbbbbbbb")]
        with pytest.raises(HTTPException) as exc:
            await self._run(
                {"places": [{"place_id": "ChIJaaaaaaaaaa", "time_slot": "오전"}]},
                places,
            )
        assert exc.value.status_code == 502
        assert "누락" in exc.value.detail

    async def test_invalid_time_slot_rejected(self):
        """허용 집합 밖의 시간대 레이블은 거부 — UI가 모르는 레이블을 렌더할 수 없다"""
        places = [make_place("ChIJaaaaaaaaaa")]
        with pytest.raises(HTTPException) as exc:
            await self._run(
                {"places": [{"place_id": "ChIJaaaaaaaaaa", "time_slot": "새벽"}]},
                places,
            )
        assert exc.value.status_code == 502
        assert "time_slot" in exc.value.detail

    async def test_all_valid_time_slots_accepted(self):
        for slot in sort_service.VALID_TIME_SLOTS:
            result = await self._run(
                {"places": [{"place_id": "ChIJaaaaaaaaaa", "time_slot": slot}]},
                [make_place("ChIJaaaaaaaaaa")],
            )
            assert result.places[0].time_slot == slot

    async def test_missing_places_key_rejected(self):
        with pytest.raises(HTTPException) as exc:
            await self._run({"wrong_key": []}, [make_place("ChIJaaaaaaaaaa")])
        assert exc.value.status_code == 502
        assert "형식" in exc.value.detail

    async def test_non_dict_item_rejected(self):
        with pytest.raises(HTTPException) as exc:
            await self._run(
                {"places": ["문자열항목"]}, [make_place("ChIJaaaaaaaaaa")]
            )
        assert exc.value.status_code == 502

    async def test_unparseable_response_rejected(self):
        """JSON이 아닌 응답은 502 — 파싱 실패가 500으로 새어나가면 안 된다"""
        with pytest.raises(HTTPException) as exc:
            await self._run("JSON이 전혀 없는 답변", [make_place("ChIJaaaaaaaaaa")])
        assert exc.value.status_code == 502
        assert "파싱" in exc.value.detail


# ── 입력 검증 (Pydantic) ─────────────────────────────────────────────────────
# 프롬프트 인젝션 방어의 1차 방어선 — security.md 규칙

class TestSortRequestValidation:
    def test_rejects_over_20_places(self):
        places = [make_place(f"ChIJ{i:010d}") for i in range(21)]
        with pytest.raises(Exception):
            SortRequest(places=places, date="2026-01-01")

    def test_rejects_invalid_date_format(self):
        with pytest.raises(Exception):
            SortRequest(places=[make_place("ChIJaaaaaaaaaa")], date="2026/01/01")

    def test_rejects_malformed_place_id(self):
        with pytest.raises(Exception):
            make_place("짧음")

    def test_use_car_defaults_true(self):
        req = SortRequest(places=[make_place("ChIJaaaaaaaaaa")], date="2026-01-01")
        assert req.use_car is True


# ── 자동생성 종류(category) — 시장(food 포함)이 점심을 차지하지 않게 정렬에 넘긴다 ──

def test_자동생성_종류가_있으면_정렬_프롬프트에_싣는다():
    meal = make_place("place_meal_0001", "우동집").model_copy(update={"category": "식당"})
    market = make_place("place_mart_0001", "시장")
    sent = json.loads(sort_service._serialize_places_for_prompt([meal, market]))
    assert sent[0]["category"] == "식당"
    assert "category" not in sent[1]  # 검색으로 넣은 장소는 types로만 판단


def test_종류_글자가_길어도_거부하지_않고_줄인다():
    p = Place.model_validate({**make_place("place_long_0001").model_dump(), "category": "식" * 50})
    assert p.category == "식" * 20


def test_빈_종류는_없는_것으로_본다():
    p = Place.model_validate({**make_place("place_none_0001").model_dump(), "category": "  "})
    assert p.category is None
