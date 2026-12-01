import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { CodeStore } from './code-store';
import { REDIS_CLIENT } from './redis.constants';

@Injectable()
export class RedisCodeStore extends CodeStore {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {
    super();
  }

  // 인증 상태는 캐시가 아니라 정합성이 필요한 데이터다.
  // Redis 장애를 삼키면 인증이 조용히 우회되므로, 여기서는 예외를 그대로 전파한다
  // (place-search 캐시는 반대로 실패를 삼키고 API를 직접 호출한다)
  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    await this.redis.set(key, JSON.stringify(value), 'PX', ttlMs);
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  }

  async update<T>(key: string, value: T): Promise<void> {
    // KEEPTTL — 값만 바꾸고 남은 만료 시간을 유지한다.
    // 'PX'로 다시 쓰면 인증 성공이 만료를 5분 연장해 버린다
    await this.redis.set(key, JSON.stringify(value), 'KEEPTTL');
  }

  async delete(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async take<T>(key: string): Promise<T | null> {
    // GETDEL(Redis 6.2+) — 조회와 삭제가 한 명령이라 동시에 두 요청이 와도 한쪽만 값을 받는다
    const raw = await this.redis.getdel(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  }
}
