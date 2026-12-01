// 인증코드·연동코드 같은 단기 상태의 저장소 추상화.
// 구현을 갈아끼우기 위해서가 아니라, 테스트에서 Redis 없이 돌리기 위해 인터페이스로 둔다.
// 운영·로컬 실행은 항상 RedisCodeStore를 쓴다 (환경별 분기 없음)
export abstract class CodeStore {
  // ttlMs가 지나면 자동 삭제된다 — 만료 청소 로직을 따로 두지 않는 이유
  abstract set<T>(key: string, value: T, ttlMs: number): Promise<void>;

  abstract get<T>(key: string): Promise<T | null>;

  // 남은 TTL을 유지한 채 값만 교체 — 인증 성공이 만료 시각을 연장하면 안 된다
  abstract update<T>(key: string, value: T): Promise<void>;

  abstract delete(key: string): Promise<void>;

  // 읽으면서 지운다(원자적) — 1회용 코드는 get 후 delete 사이에 같은 코드가 두 번 쓰일 수 있어 이걸 쓴다
  abstract take<T>(key: string): Promise<T | null>;
}
