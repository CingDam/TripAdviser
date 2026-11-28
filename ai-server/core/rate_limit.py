from fastapi import Request
from slowapi.util import get_remote_address


def client_key(request: Request) -> str:
    """rate limit 키 — Nest 프록시가 넘겨준 실제 사용자 IP(X-Client-IP)를 우선 사용.

    ai-server는 Nest를 거쳐서만 호출되므로 원격 주소는 항상 Nest 서버 IP다.
    그대로 쓰면 모든 사용자가 한 버킷을 공유해 채팅 20회/분·자동생성 5회/분을 전체가 나눠 쓴다.
    X-Client-IP는 internal_auth_middleware가 X-Internal-Secret을 검증한 요청에만 도달하므로
    외부에서 위조할 수 없다. 헤더가 없으면(로컬 직접 호출) 원격 주소로 폴백.
    """
    forwarded = request.headers.get("X-Client-IP", "").strip()
    return forwarded or get_remote_address(request)
