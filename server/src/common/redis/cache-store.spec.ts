import { Test } from '@nestjs/testing';
import { CacheStore } from './cache-store';
import { REDIS_CLIENT } from './redis.constants';

// 캐시는 없어도 기능이 동작해야 한다 — Redis가 죽어도 호출자에게 예외가 새면
// place-search 전체가 500으로 떨어진다. 그 계약을 고정한다
describe('CacheStore', () => {
  const build = async (redis: unknown) => {
    const module = await Test.createTestingModule({
      providers: [CacheStore, { provide: REDIS_CLIENT, useValue: redis }],
    }).compile();
    return module.get(CacheStore);
  };

  it('저장한 값을 그대로 돌려준다', async () => {
    const store = await build({
      get: jest.fn().mockResolvedValue(JSON.stringify({ lat: 37.5 })),
      set: jest.fn(),
    });

    await expect(store.get('k')).resolves.toEqual({ lat: 37.5 });
  });

  it('없는 키는 null을 돌려준다', async () => {
    const store = await build({
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn(),
    });

    await expect(store.get('k')).resolves.toBeNull();
  });

  it('Redis 조회가 실패해도 예외를 던지지 않고 null을 돌려준다', async () => {
    const store = await build({
      get: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      set: jest.fn(),
    });

    // null이면 호출자는 캐시 미스로 보고 원본 API를 호출한다
    await expect(store.get('k')).resolves.toBeNull();
  });

  it('Redis 저장이 실패해도 예외를 던지지 않는다', async () => {
    const store = await build({
      get: jest.fn(),
      set: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    });

    await expect(store.set('k', { a: 1 }, 1000)).resolves.toBeUndefined();
  });

  it('TTL을 PX 밀리초로 전달한다', async () => {
    const set = jest.fn();
    const store = await build({ get: jest.fn(), set });

    await store.set('k', { a: 1 }, 5000);

    expect(set).toHaveBeenCalledWith('k', JSON.stringify({ a: 1 }), 'PX', 5000);
  });
});
