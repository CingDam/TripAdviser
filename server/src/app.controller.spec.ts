import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { REDIS_CLIENT } from './common/redis/redis.constants';

describe('GET /api/health', () => {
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

  it('DB·Redis가 모두 응답하면 ok, 200', async () => {
    db.query.mockResolvedValue([{ 1: 1 }]);
    redis.ping.mockResolvedValue('PONG');
    const r = res();

    await expect(controller.health(r)).resolves.toEqual({
      status: 'ok',
      db: 'up',
      redis: 'up',
    });
    expect(status).not.toHaveBeenCalled();
  });

  it('DB가 실패하면 503과 어느 쪽이 죽었는지 알려준다', async () => {
    db.query.mockRejectedValue(new Error('ECONNREFUSED'));
    redis.ping.mockResolvedValue('PONG');
    const r = res();

    await expect(controller.health(r)).resolves.toMatchObject({
      status: 'error',
      db: 'down',
      redis: 'up',
    });
    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
