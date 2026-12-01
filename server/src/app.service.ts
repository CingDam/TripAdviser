import { Inject, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './common/redis/redis.constants';

export interface HealthResult {
  status: 'ok' | 'error';
  db: 'up' | 'down';
  redis: 'up' | 'down';
}

// 한 확인이 걸려 헬스체크 전체가 멈추지 않게 각 확인에 상한을 둔다
const CHECK_TIMEOUT_MS = 2_000;

const within = <T>(p: Promise<T>): Promise<T> =>
  Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), CHECK_TIMEOUT_MS),
    ),
  ]);

@Injectable()
export class AppService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  // MySQL·Redis 연결 확인 — 하나라도 안 되면 error(컨트롤러가 503으로 응답)
  // MongoDB(채팅 기록)는 빼 둔다: 채팅이 안 돼도 일정·로그인은 쓸 수 있어 서버를 재시작할 이유가 아니다
  async health(): Promise<HealthResult> {
    const [db, redis] = await Promise.all([
      within(this.db.query('SELECT 1')).then(
        () => 'up' as const,
        () => 'down' as const,
      ),
      within(this.redis.ping()).then(
        () => 'up' as const,
        () => 'down' as const,
      ),
    ]);
    return {
      status: db === 'up' && redis === 'up' ? 'ok' : 'error',
      db,
      redis,
    };
  }
}
