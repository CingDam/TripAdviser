import { Global, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import Redis from 'ioredis';
import { CacheStore } from './cache-store';
import { CodeStore } from './code-store';
import { RedisCodeStore } from './redis-code-store';
import { REDIS_CLIENT } from './redis.constants';

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Redis(config.getOrThrow<string>('REDIS_URL'), {
          // 재연결 대기 중 명령을 무한정 쌓지 않고 즉시 실패시킨다 —
          // 인증 요청이 응답 없이 매달리는 것보다 에러가 낫다
          maxRetriesPerRequest: 3,
        }),
    },
    { provide: CodeStore, useClass: RedisCodeStore },
    CacheStore,
  ],
  exports: [REDIS_CLIENT, CodeStore, CacheStore],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(private readonly moduleRef: ModuleRef) {}

  // 종료 시 연결을 닫지 않으면 Nest가 이벤트 루프를 비우지 못해 프로세스가 매달린다
  async onApplicationShutdown(): Promise<void> {
    const client = this.moduleRef.get<Redis>(REDIS_CLIENT);
    // 종료 순서에 따라 이미 닫혔을 수 있다 — 그 경우의 예외는 무시한다
    await client.quit().catch(() => undefined);
  }
}
