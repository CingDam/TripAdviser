import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { CacheStore } from '../common/redis/cache-store';
import { OpeningHoursService } from './opening-hours.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function setup(cached: Record<string, unknown> = {}) {
  const store = new Map<string, unknown>(Object.entries(cached));
  const cache = {
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: unknown) => {
      store.set(key, value);
      return Promise.resolve();
    }),
  };
  const config = { getOrThrow: jest.fn(() => 'test-key') };
  const service = new OpeningHoursService(
    config as unknown as ConfigService,
    cache as unknown as CacheStore,
  );
  return { service, cache };
}

function notFound(): Error {
  return Object.assign(new Error('404'), {
    isAxiosError: true,
    response: { status: 404 },
  });
}

describe('OpeningHoursService', () => {
  beforeEach(() => {
    mockedAxios.get.mockReset();
    // jest.mock은 isAxiosError까지 가짜로 바꾸므로 실제 판정 규칙을 흉내 낸다
    (mockedAxios.isAxiosError as unknown as jest.Mock).mockImplementation(
      (e: unknown) =>
        typeof e === 'object' && e !== null && 'isAxiosError' in e,
    );
  });

  it('조회한 영업시간을 7일 캐시하고 돌려준다', async () => {
    const { service, cache } = setup();
    mockedAxios.get.mockResolvedValue({
      data: {
        regularOpeningHours: {
          periods: [
            {
              open: { day: 1, hour: 9, minute: 30 },
              close: { day: 1, hour: 18, minute: 0 },
            },
          ],
        },
      },
    });

    const result = await service.openingHours(['ChIJa']);

    expect(result.ChIJa).toEqual([
      {
        open: { day: 1, hour: 9, minute: 30 },
        close: { day: 1, hour: 18, minute: 0 },
      },
    ]);
    expect(cache.set).toHaveBeenCalledWith(
      'places:hours:ChIJa',
      { p: result.ChIJa },
      SEVEN_DAYS_MS,
    );
  });

  it('응답에서 생략된 0 값(일요일·정각)을 0으로 채운다', async () => {
    const { service } = setup();
    // Places API(New) JSON은 day 0·minute 0을 아예 보내지 않는다
    mockedAxios.get.mockResolvedValue({
      data: {
        regularOpeningHours: {
          periods: [{ open: { hour: 10 }, close: { hour: 17 } }],
        },
      },
    });

    const result = await service.openingHours(['ChIJa']);

    expect(result.ChIJa).toEqual([
      {
        open: { day: 0, hour: 10, minute: 0 },
        close: { day: 0, hour: 17, minute: 0 },
      },
    ]);
  });

  it('닫는 시각이 없으면 24시간 영업(close null)으로 둔다', async () => {
    const { service } = setup();
    mockedAxios.get.mockResolvedValue({
      data: { regularOpeningHours: { periods: [{ open: {} }] } },
    });

    const result = await service.openingHours(['ChIJa']);

    expect(result.ChIJa).toEqual([
      { open: { day: 0, hour: 0, minute: 0 }, close: null },
    ]);
  });

  it('캐시에 있으면 Google을 다시 부르지 않는다 — 캐시된 null(없는 장소) 포함', async () => {
    const { service } = setup({
      'places:hours:ChIJa': { p: [] },
      'places:hours:ChIJb': { p: null },
    });

    const result = await service.openingHours(['ChIJa', 'ChIJb']);

    expect(result).toEqual({ ChIJa: [], ChIJb: null });
    expect(mockedAxios.get.mock.calls).toHaveLength(0);
  });

  it('없는 place_id(404)는 하루 동안 null로 캐시한다 — 과금 반복 방지, 임의 id 누적 제한', async () => {
    const { service, cache } = setup();
    mockedAxios.get.mockRejectedValue(notFound());

    const result = await service.openingHours(['ChIJgone']);

    expect(result.ChIJgone).toBeNull();
    expect(cache.set).toHaveBeenCalledWith(
      'places:hours:ChIJgone',
      { p: null },
      ONE_DAY_MS,
    );
  });

  it('타임아웃·429 같은 일시 오류는 캐시하지 않는다 — 다음에 다시 시도', async () => {
    const { service, cache } = setup();
    mockedAxios.get.mockRejectedValue(new Error('timeout'));

    const result = await service.openingHours(['ChIJa']);

    expect(result.ChIJa).toBeNull();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('같은 place_id가 여러 번 와도 한 번만 조회한다', async () => {
    const { service } = setup();
    mockedAxios.get.mockResolvedValue({ data: {} });

    await service.openingHours(['ChIJa', 'ChIJa', 'ChIJa']);

    expect(mockedAxios.get.mock.calls).toHaveLength(1);
  });
});
