import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import Redis from 'ioredis';
import { RedisModule } from './common/redis/redis.module';
import { REDIS_CLIENT } from './common/redis/redis.constants';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { NotificationModule } from './notification/notification.module';
import { CityModule } from './city/city.module';
import { CommunityModule } from './community/community.module';
import { PlanModule } from './plan/plan.module';
import { ReviewModule } from './review/review.module';
import { UserModule } from './user/user.module';
import { PlaceSearchModule } from './place-search/place-search.module';
import { AiProxyModule } from './ai-proxy/ai-proxy.module';
import { AdminModule } from './admin/admin.module';
import { AgentTraceModule } from './agent-trace/agent-trace.module';
import { AiConversationModule } from './ai-conversation/ai-conversation.module';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard';

@Module({
  imports: [
    // .env 전역 로드
    ConfigModule.forRoot({ isGlobal: true }),

    // Rate Limiting — 기본 60회/분, 인증 엔드포인트는 @Throttle로 별도 제한
    RedisModule,
    // 저장소를 Redis로 둔다 — 기본 인메모리는 인스턴스마다 카운터가 따로 놀아
    // 스케일아웃 시 실효 제한이 인스턴스 수만큼 뚫린다(브루트포스 방지가 무력화).
    // RedisModule이 export하는 클라이언트를 재사용해 연결을 늘리지 않는다
    ThrottlerModule.forRootAsync({
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis) => ({
        throttlers: [{ ttl: 60_000, limit: 60 }],
        storage: new ThrottlerStorageRedisService(redis),
      }),
    }),

    // TypeORM — DB 연결 설정은 .env에서만 관리
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const host = config.get<string>('DB_HOST') || 'mysql.railway.internal';
        const port = config.get<number>('DB_PORT') || 3306;
        const username = config.get<string>('DB_USER') || 'root';
        const password = config.get<string>('DB_PASSWORD') || '';
        const database = config.get<string>('DB_NAME') || 'tripit';

        const missing = [
          'DB_HOST',
          'DB_PORT',
          'DB_USER',
          'DB_PASSWORD',
          'DB_NAME',
        ].filter((key) => !config.get(key));
        if (missing.length > 0) {
          console.warn(
            `[TypeORM] Missing env vars (using defaults): ${missing.join(', ')}`,
          );
        }

        console.log(
          `[TypeORM] Connecting to MySQL — host=${host} port=${port} user=${username} database=${database}`,
        );

        return {
          type: 'mysql',
          host,
          port,
          username,
          password,
          database,
          autoLoadEntities: true,
          // synchronize: true는 개발 중에만 사용 — 프로덕션에서는 migration으로 교체
          synchronize: false,
        };
      },
    }),

    // Mongoose — 채팅 메시지 전용 MongoDB 연결
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGODB_URI'),
      }),
    }),

    CommonModule,
    AuthModule,
    NotificationModule,
    UserModule,
    CityModule,
    PlanModule,
    CommunityModule,
    ReviewModule,
    PlaceSearchModule,
    AiProxyModule,
    ChatModule,
    AdminModule,
    AgentTraceModule,
    AiConversationModule,
  ],
  // /api/health(생존)·/api/health/ready(DB·Redis) — 여기 빠지면 라우트가 안 생겨 배포 헬스체크가 404로 실패한다
  controllers: [AppController],
  providers: [
    AppService,
    // 전역 Rate Limit Guard — ThrottlerModule 설정 자동 적용
    // ai-server 내부 호출(검증된 X-Internal-Secret)은 제외 — AppThrottlerGuard 참고
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
})
export class AppModule {}
