import { isVisitableCandidate } from './resolve-filter';

describe('isVisitableCandidate', () => {
  it('일반 관광지·식당은 통과한다', () => {
    expect(
      isVisitableCandidate(
        {
          name: '구노잔 도쇼구',
          types: ['place_of_worship', 'point_of_interest'],
        },
        '관광지',
      ),
    ).toBe(true);
    expect(
      isVisitableCandidate(
        { name: '사와야카', types: ['restaurant', 'food'] },
        '식당',
      ),
    ).toBe(true);
  });

  it('여행 도시 자체(시·市 접미사 포함)는 거른다', () => {
    expect(
      isVisitableCandidate(
        { name: '시즈오카시', types: ['locality', 'political'] },
        '관광지',
        '시즈오카',
      ),
    ).toBe(false);
    expect(
      isVisitableCandidate(
        { name: '静岡市', types: ['locality', 'political'] },
        '관광지',
        '静岡',
      ),
    ).toBe(false);
  });

  it('여행 도시가 아닌 마을은 목적지라 남긴다', () => {
    expect(
      isVisitableCandidate(
        { name: '시라카와고', types: ['locality', 'political'] },
        '관광지',
        '다카야마',
      ),
    ).toBe(true);
  });

  it('광역 행정구역·나라는 이름과 관계없이 거른다', () => {
    expect(
      isVisitableCandidate(
        { name: '시즈오카현', types: ['administrative_area_level_1'] },
        '관광지',
        '시즈오카',
      ),
    ).toBe(false);
  });

  it('동네는 목적지일 수 있어 남긴다', () => {
    expect(
      isVisitableCandidate(
        { name: '하라주쿠', types: ['neighborhood', 'political'] },
        '쇼핑',
      ),
    ).toBe(true);
  });

  it('업종 타입 없이 이름에 회사 표기가 있으면 거른다', () => {
    expect(
      isVisitableCandidate(
        {
          name: '(株)静岡朝日テレビ',
          types: ['point_of_interest', 'establishment'],
        },
        '관광지',
      ),
    ).toBe(false);
  });

  it('회사 사무실 타입은 거른다', () => {
    expect(
      isVisitableCandidate(
        { name: 'ABC Holdings', types: ['corporate_office'] },
        '관광지',
      ),
    ).toBe(false);
  });

  it('생성 카테고리면 숙소를 거른다', () => {
    expect(
      isVisitableCandidate(
        { name: '호텔 센추리 시즈오카', types: ['lodging', 'hotel'] },
        '식당',
      ),
    ).toBe(false);
  });

  it('카테고리가 없으면(사용자가 직접 고른 숙소) 숙소를 남긴다', () => {
    expect(
      isVisitableCandidate({
        name: '호텔 센추리 시즈오카',
        types: ['lodging'],
      }),
    ).toBe(true);
  });

  it('명소로도 분류되면 지역·숙소 타입이어도 남긴다', () => {
    expect(
      isVisitableCandidate(
        {
          name: '도쿄도청 전망대',
          types: ['tourist_attraction', 'local_government_office'],
        },
        '관광지',
      ),
    ).toBe(true);
    expect(
      isVisitableCandidate(
        { name: '역사 료칸', types: ['japanese_inn', 'historical_landmark'] },
        '관광지',
      ),
    ).toBe(true);
  });
});
