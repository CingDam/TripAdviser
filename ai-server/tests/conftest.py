"""pytest 공통 설정 — 테스트 수집 전에 필수 환경변수를 주입한다.

config.py는 import 시점에 `settings = Settings()`를 실행하므로,
gemini_api_key가 없으면 테스트 collection 단계에서 ValidationError로 죽는다.
CI에는 .env가 없으므로 여기서 더미 값을 넣어 import를 통과시킨다.
(실제 LLM 호출은 테스트하지 않으므로 유효한 키일 필요가 없다)

os.environ 직접 조작은 config.py의 Settings보다 먼저 실행돼야 해서 불가피하다.
"""
import os
import sys
from pathlib import Path

os.environ.setdefault("GEMINI_API_KEY", "test-dummy-key")

# ai-server 루트를 import 경로에 추가 — `from services...`가 어느 위치에서 실행해도 동작하도록
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
