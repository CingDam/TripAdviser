import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { CityService } from './city.service';
import { PexelsService } from './pexels.service';
import { City } from './entities/city.entity';
import { Plan } from '../plan/entities/plan.entity';

describe('CityService 대표 사진 다시 받기', () => {
  const cityRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn((c: City) => Promise.resolve(c)),
    create: jest.fn(),
    createQueryBuilder: jest.fn(),
  };
  const pexels = { fetchCityImageUrl: jest.fn() };
  let service: CityService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        CityService,
        { provide: getRepositoryToken(City), useValue: cityRepo },
        { provide: getRepositoryToken(Plan), useValue: {} },
        { provide: PexelsService, useValue: pexels },
      ],
    }).compile();
    service = module.get(CityService);
  });

  it('새 사진을 받으면 저장한다', async () => {
    cityRepo.findOne.mockResolvedValue({
      cityNum: 1,
      cityName: '시즈오카',
      country: '일본',
      imageUrl: 'old',
    });
    pexels.fetchCityImageUrl.mockResolvedValue('new');

    const city = await service.refreshImage(1);

    expect(city.imageUrl).toBe('new');
    expect(cityRepo.save).toHaveBeenCalled();
  });

  it('새 사진을 못 받으면 기존 사진을 지우지 않는다', async () => {
    cityRepo.findOne.mockResolvedValue({
      cityNum: 1,
      cityName: '시즈오카',
      country: '일본',
      imageUrl: 'old',
    });
    pexels.fetchCityImageUrl.mockResolvedValue(null);

    const city = await service.refreshImage(1);

    expect(city.imageUrl).toBe('old');
    expect(cityRepo.save).not.toHaveBeenCalled();
  });

  it('없는 도시는 404', async () => {
    cityRepo.findOne.mockResolvedValue(null);
    await expect(service.refreshImage(99)).rejects.toThrow(NotFoundException);
    expect(pexels.fetchCityImageUrl).not.toHaveBeenCalled();
  });

  it('전체 다시 받기는 바뀐 도시만 저장하고 수를 센다', async () => {
    cityRepo.find.mockResolvedValue([
      { cityNum: 1, cityName: 'A', country: 'X', imageUrl: 'same' },
      { cityNum: 2, cityName: 'B', country: 'X', imageUrl: 'old' },
      { cityNum: 3, cityName: 'C', country: 'X', imageUrl: 'keep' },
    ]);
    pexels.fetchCityImageUrl
      .mockResolvedValueOnce('same')
      .mockResolvedValueOnce('new')
      .mockResolvedValueOnce(null);

    await expect(service.refreshAllImages()).resolves.toEqual({
      updated: 1,
      total: 3,
    });
    expect(cityRepo.save).toHaveBeenCalledTimes(1);
  });
});
