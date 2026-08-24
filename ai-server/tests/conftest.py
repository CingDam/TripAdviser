"""pytest 공통 설정 — 테스트 수집 전에 필수 환경변수를 주입한다.

config.py는 import 시점에 `settings = Settings()`를 실행하므로,
gemini_api_key가 없으면 테스트 collection 단계에서 ValidationError로 죽는다.
CI에는 .env가 없으므로 여기서 더미 값을 넣어 import를 통과시킨다.
(실제 LLM 호출은 테스트하지 않으므로 유효한 키일 필요가 없다)

os.environ 직접 조작은 config.py의 Settings보다 먼저 실행돼야 해서 불가피하다.
"""
import os
import sys

import pytest
from pathlib import Path

os.environ.setdefault("GEMINI_API_KEY", "test-dummy-key")

# ai-server 루트를 import 경로에 추가 — `from services...`가 어느 위치에서 실행해도 동작하도록
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


@pytest.fixture(autouse=True)
def block_external_network(monkeypatch):
    """테스트 중 외부 네트워크 호출을 차단한다.

    모킹이 어긋나면 조용히 실제 Gemini API로 나가서 과금되고, CI에서는
    유효한 키가 없어 엉뚱한 인증 오류로 실패한다(진짜 원인을 가린다).
    외부 주소 연결을 막아 "모킹 누락"을 즉시 드러낸다.

    localhost는 허용한다 — asyncio 이벤트 루프가 내부 self-pipe 소켓을 쓰기 때문에
    전부 막으면 비동기 테스트 자체가 setup 단계에서 죽는다.
    """
    import socket

    real_connect = socket.socket.connect

    def guard(self, address, *args, **kwargs):
        host = address[0] if isinstance(address, tuple) else address
        if host not in ("127.0.0.1", "::1", "localhost"):
            raise RuntimeError(
                f"테스트에서 외부 네트워크 호출 발생({host}) — "
                "LLM/외부 API 모킹이 누락됐는지 확인하세요"
            )
        return real_connect(self, address, *args, **kwargs)

    monkeypatch.setattr(socket.socket, "connect", guard)
