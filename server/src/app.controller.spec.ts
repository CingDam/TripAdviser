import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { AppController } from './app.controller';
import { AppModule } from './app.module';
import { AppService } from './app.service';
import { REDIS_CLIENT } from './common/redis/redis.constants';

describe('GET /api/health', () => {
  it('생존 확인은 의존성과 상관없이 ok', () => {
    expect(controller.live()).toEqual({ status: 'ok' });
    expect(db.query).not.toHaveBeenCalled();
    expect(redis.ping).not.toHaveBeenCalled();
  });

  const db = { query: jest.fn() };
  const redis = { ping: jest.fn() };
  let controller: AppController;
  const status = jest.fn();
  const res = () => ({ status }) as unknown as Response;

  beforeEach(async () => {
    jest.clearAllMocks();
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: getDataSourceToken(), useValue: db },
        { provide: REDIS_CLIENT, useValue: redis },
      ],
    }).compile();
    controller = app.get(AppController);
  });

  it('ready: DB·Redis가 모두 응답하면 ok, 200', async () => {
    db.query.mockResolvedValue([{ 1: 1 }]);
    redis.ping.mockResolvedValue('PONG');
    const r = res();

    await expect(controller.ready(r)).resolves.toEqual({
      status: 'ok',
      db: 'up',
      redis: 'up',
    });
    expect(status).not.toHaveBeenCalled();
  });

  it('ready: DB가 실패하면 503과 어느 쪽이 죽었는지 알려준다', async () => {
    db.query.mockRejectedValue(new Error('ECONNREFUSED'));
    redis.ping.mockResolvedValue('PONG');
    const r = res();

    await expect(controller.ready(r)).resolves.toMatchObject({
      status: 'error',
      db: 'down',
      redis: 'up',
    });
    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });
});

describe('AppModule', () => {
  // 컨트롤러를 직접 넣는 위 테스트로는 모듈 등록 누락(운영 404)을 못 잡는다
  it('헬스 컨트롤러가 등록돼 있다', () => {
    const controllers = Reflect.getMetadata(
      MODULE_METADATA.CONTROLLERS,
      AppModule,
    ) as unknown[];
    expect(controllers).toContain(AppController);
  });
});
