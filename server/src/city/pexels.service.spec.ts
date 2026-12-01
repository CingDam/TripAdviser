import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import {
  PexelsService,
  englishNames,
  pickCityPhoto,
  type PexelsPhoto,
} from './pexels.service';

const photo = (alt: string | null, url: string): PexelsPhoto => ({
  alt,
  src: { large2x: url, large: url },
});

describe('pickCityPhoto', () => {
  it('설명에 영문 도시 이름이 있는 사진을 고른다', () => {
    const picked = pickCityPhoto(
      [
        photo('a glass of chocolate drink', 'drink'),
        photo('Shizuoka castle park', 'castle'),
      ],
      'Shizuoka',
    );
    expect(picked?.src.large2x).toBe('castle');
  });

  it('맞는 설명이 없으면 첫 사진', () => {
    expect(
      pickCityPhoto([photo('city night', 'a'), photo(null, 'b')], 'Nara')?.src
        .large2x,
    ).toBe('a');
  });

  it('결과가 없으면 null', () => {
    expect(pickCityPhoto([], 'Nara')).toBeNull();
  });
});

describe('englishNames', () => {
  it('locality를 도시로 쓴다', () => {
    expect(
      englishNames([
        { long_name: 'Shizuoka', types: ['locality', 'political'] },
        { long_name: 'Shizuoka', types: ['administrative_area_level_1'] },
        { long_name: 'Japan', types: ['country'] },
      ]),
    ).toEqual({ city: 'Shizuoka', country: 'Japan' });
  });

  it('locality가 없으면 광역 행정구역 — 광주광역시', () => {
    expect(
      englishNames([
        { long_name: 'Gwangju', types: ['administrative_area_level_1'] },
        { long_name: 'South Korea', types: ['country'] },
      ]),
    ).toEqual({ city: 'Gwangju', country: 'South Korea' });
  });
});

describe('PexelsService.fetchCityImageUrl', () => {
  const http = { get: jest.fn() };
  let service: PexelsService;

  beforeEach(async () => {
    http.get.mockReset();
    const module = await Test.createTestingModule({
      providers: [
        PexelsService,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => 'pexels-key',
            get: () => 'maps-key',
          },
        },
        { provide: HttpService, useValue: http },
      ],
    }).compile();
    service = module.get(PexelsService);
  });

  it('영문 이름으로 검색하고 설명이 맞는 사진을 고른다', async () => {
    http.get
      .mockReturnValueOnce(
        of({
          data: {
            status: 'OK',
            results: [
              {
                address_components: [
                  { long_name: 'Shizuoka', types: ['locality'] },
                  { long_name: 'Japan', types: ['country'] },
                ],
              },
            ],
          },
        }),
      )
      .mockReturnValueOnce(
        of({
          data: {
            total_results: 2,
            photos: [
              photo('cocktail', 'drink'),
              photo('Shizuoka city view', 'view'),
            ],
          },
        }),
      );

    await expect(service.fetchCityImageUrl('시즈오카', '일본')).resolves.toBe(
      'view',
    );
    const pexelsCall = http.get.mock.calls[1] as [
      string,
      { params: Record<string, unknown> },
    ];
    expect(pexelsCall[1].params.query).toBe('Shizuoka Japan city');
    expect(pexelsCall[1].params.locale).toBeUndefined();
  });

  it('영문 이름을 못 구하면 한글 검색어 + 한국어 locale로 검색한다', async () => {
    http.get
      .mockReturnValueOnce(throwError(() => new Error('geocode down')))
      .mockReturnValueOnce(
        of({ data: { total_results: 1, photos: [photo(null, 'x')] } }),
      );

    await expect(service.fetchCityImageUrl('나라시', '일본')).resolves.toBe(
      'x',
    );
    const pexelsCall = http.get.mock.calls[1] as [
      string,
      { params: Record<string, unknown> },
    ];
    expect(pexelsCall[1].params).toMatchObject({
      query: '나라시 일본',
      locale: 'ko-KR',
    });
  });

  it('Pexels가 실패하면 null — 도시 생성을 막지 않는다', async () => {
    http.get
      .mockReturnValueOnce(
        of({ data: { status: 'ZERO_RESULTS', results: [] } }),
      )
      .mockReturnValueOnce(throwError(() => new Error('429')));

    await expect(service.fetchCityImageUrl('도쿄', '일본')).resolves.toBeNull();
  });
});
