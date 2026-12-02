import { webcrypto } from 'crypto';
import { setDefaultResultOrder } from 'dns';

// Node.js 18 이하에서 globalThis.crypto가 없어 TypeORM이 크래시하는 문제 방지
if (!globalThis.crypto) {
  (globalThis as unknown as { crypto: Crypto }).crypto =
    webcrypto as unknown as Crypto;
}

// Railway 환경에서 IPv6 DNS 응답을 우선 사용해 SMTP 등 외부 연결이 ENETUNREACH로 실패하는 문제 방지
setDefaultResultOrder('ipv4first');

import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpLoggingInterceptor } from './common/http-logging.interceptor';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { RedisIoAdapter } from './common/redis/redis-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Railway 프록시 뒤에서 실행되므로 X-Forwarded-For의 첫 홉을 클라이언트 IP로 신뢰한다.
  // 이게 없으면 req.ip가 프록시 IP로 모두 같아져, ThrottlerGuard(IP 기준)가 전체 사용자를
  // 한 버킷으로 묶는다 — 전역 60회/분, AI 일정 생성 5회/분을 모든 사용자가 나눠 써 429가 난다
  app.set('trust proxy', 1);

  // 기본 보안 헤더(nosniff·프레임 차단·HSTS 등).
  // CSP는 끈다 — JSON API라 효과가 적고, /api/docs(Swagger)의 인라인 스크립트를 막는다.
  // CORP는 cross-origin — 기본값(same-origin)이면 개발 환경 /uploads 이미지를 다른 포트의 클라이언트가 못 읽는다
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // 개발 환경에서 로컬 업로드 파일을 정적으로 서빙
  if ((process.env.NODE_ENV ?? 'development') !== 'production') {
    app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads' });
  }

  // CLIENT_URL 없으면 로컬 개발 폴백 — Railway 배포 시 환경변수로 주입
  const clientUrl = process.env.CLIENT_URL ?? 'http://localhost:3000';
  app.enableCors({ origin: clientUrl, credentials: true });

  app.useGlobalInterceptors(new HttpLoggingInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());

  // DTO 자동 검증 — class-validator 데코레이터 활성화
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  app.setGlobalPrefix('api');

  // API 문서 — /api/docs. 운영에서는 SWAGGER_ENABLED=true일 때만 연다(관리자 API 목록까지 공개되므로)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd || process.env.SWAGGER_ENABLED === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Planit API')
      .setDescription('여행 일정 플래너 Planit의 NestJS API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, config),
    );
  }

  // Socket.IO를 Redis pub/sub으로 묶는다 — listen 전에 연결해야 게이트웨이가 어댑터를 쓴다
  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connect();
  app.useWebSocketAdapter(redisIoAdapter);

  // 종료 시 pub/sub 연결을 닫지 않으면 이벤트 루프가 비지 않아 프로세스가 매달린다
  app.enableShutdownHooks();

  const port = process.env.PORT ?? 3001;
  await app.listen(port);
}
void bootstrap();
