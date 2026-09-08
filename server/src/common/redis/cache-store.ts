import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

// 외부 API 응답 캐시. CodeStore(인증)와 장애 대응이 정반대다 —
// 캐시는 없어도 기능이 동작해야 하므로 Redis 실패를 삼키고 호출자가 원본을 호출하게 둔다.
// (인증은 실패를 전파해야 한다 — 삼키면 인증이 조용히 우회된다)
@Injectable()
export class CacheStore {
  private readonly logger = new Logger(CacheStore.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  // 캐시 미스와 Redis 장애를 호출자가 구분할 필요가 없다 — 둘 다 원본을 호출하면 된다
  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = await this.redis.get(key);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch (err: unknown) {
      this.logger.warn(`캐시 조회 실패 — key:${key} error:${String(err)}`);
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), 'PX', ttlMs);
    } catch (err: unknown) {
      this.logger.warn(`캐시 저장 실패 — key:${key} error:${String(err)}`);
    }
  }
}
