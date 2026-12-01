import { DomainRuleError } from '../../common/domain-rule.error';
import { Itinerary, MAX_STOPS_PER_DAY, StopInput } from './itinerary';
import { PLAN_NAME_MAX, copiedPlanName } from './plan-name';
import { MAX_TRIP_DAYS, TripPeriod } from './trip-period';

const stop = (
  planDate: string,
  sortOrder: number,
  extra: Partial<StopInput> = {},
): StopInput => ({
  planDate,
  sortOrder,
  placeId: `ChIJ${planDate}${sortOrder}`,
  locationName: '장소',
  lat: 35,
  lng: 139,
  ...extra,
});

describe('TripPeriod', () => {
  it('시작·종료가 있으면 그 안의 날짜만 포함한다', () => {
    const p = TripPeriod.of('2026-12-01', '2026-12-03');
    expect(p.contains('2026-12-01')).toBe(true);
    expect(p.contains('2026-12-03T09:00:00Z')).toBe(true);
    expect(p.contains('2026-12-04')).toBe(false);
  });

  it('날짜가 없으면 제한하지 않는다 (예전 일정 호환)', () => {
    expect(TripPeriod.of().contains('1999-01-01')).toBe(true);
  });

  it('종료일이 시작일보다 빠르면 거부한다', () => {
    expect(() => TripPeriod.of('2026-12-05', '2026-12-01')).toThrow(
      DomainRuleError,
    );
  });

  it(`${MAX_TRIP_DAYS}일을 넘으면 거부한다`, () => {
    expect(() => TripPeriod.of('2026-12-01', '2026-12-30')).not.toThrow();
    expect(() => TripPeriod.of('2026-12-01', '2026-12-31')).toThrow(
      DomainRuleError,
    );
  });
});

describe('Itinerary', () => {
  const period = TripPeriod.of('2026-12-01', '2026-12-02');

  it('같은 장소를 하루에 여러 번 넣어도 모두 저장한다', () => {
    const same = { placeId: 'ChIJsamePlace01' };
    const it = Itinerary.from(
      [
        stop('2026-12-01', 0, same),
        stop('2026-12-01', 1),
        stop('2026-12-01', 2, same),
      ],
      period,
    );
    expect(it.stops.map((s) => s.placeId)).toEqual([
      'ChIJsamePlace01',
      'ChIJ2026-12-011',
      'ChIJsamePlace01',
    ]);
  });

  it('메모는 앞뒤 공백을 지우고 200자로 자르며, 공백뿐이면 null', () => {
    const it = Itinerary.from(
      [
        stop('2026-12-01', 0, { memo: '  예약 1234  ' }),
        stop('2026-12-01', 1, { memo: 'ㄱ'.repeat(201) }),
        stop('2026-12-01', 2, { memo: '   ' }),
      ],
      period,
    );
    expect(it.stops.map((s) => s.memo)).toEqual([
      '예약 1234',
      'ㄱ'.repeat(200),
      null,
    ]);
  });

  it('날짜별 순서를 보낸 순서대로 0부터 다시 매긴다', () => {
    const it = Itinerary.from(
      [
        stop('2026-12-01', 5),
        stop('2026-12-02', 9),
        stop('2026-12-01', 2),
        stop('2026-12-01', 2),
      ],
      period,
    );
    const day1 = it.stops.filter((s) => s.planDate === '2026-12-01');
    expect(day1.map((s) => s.sortOrder)).toEqual([0, 1, 2]);
    // 같은 sortOrder(2)는 보낸 순서 유지, 5는 맨 뒤
    expect(day1.map((s) => s.placeId)).toEqual([
      'ChIJ2026-12-012',
      'ChIJ2026-12-012',
      'ChIJ2026-12-015',
    ]);
    expect(it.stops.find((s) => s.planDate === '2026-12-02')?.sortOrder).toBe(
      0,
    );
  });

  it('텍스트는 DB 컬럼 길이에 맞게 자른다', () => {
    const [s] = Itinerary.from(
      [
        stop('2026-12-01', 0, {
          locationName: '가'.repeat(80),
          address: 'a'.repeat(150),
          tel: '0'.repeat(30),
        }),
      ],
      period,
    ).stops;
    expect(s.locationName).toHaveLength(50);
    expect(s.address).toHaveLength(100);
    expect(s.tel).toHaveLength(20);
  });

  it('여행 기간 밖 날짜는 거부한다', () => {
    expect(() => Itinerary.from([stop('2026-12-03', 0)], period)).toThrow(
      '여행 기간 밖',
    );
  });

  it('위도·경도 한쪽만 있거나 범위를 벗어나면 거부한다', () => {
    expect(() =>
      Itinerary.from([stop('2026-12-01', 0, { lng: null })], period),
    ).toThrow(DomainRuleError);
    expect(() =>
      Itinerary.from([stop('2026-12-01', 0, { lat: 91 })], period),
    ).toThrow(DomainRuleError);
  });

  it('좌표가 아예 없는 장소는 허용한다', () => {
    expect(() =>
      Itinerary.from([stop('2026-12-01', 0, { lat: null, lng: null })], period),
    ).not.toThrow();
  });

  it(`하루 ${MAX_STOPS_PER_DAY}곳을 넘으면 거부한다`, () => {
    const many = Array.from({ length: MAX_STOPS_PER_DAY + 1 }, (_, i) =>
      stop('2026-12-01', i),
    );
    expect(() => Itinerary.from(many, period)).toThrow(DomainRuleError);
  });

  it('잘리면 다른 장소가 되는 장소 ID는 자르지 않고 거부한다', () => {
    expect(() =>
      Itinerary.from(
        [stop('2026-12-01', 0, { placeId: 'x'.repeat(101) })],
        period,
      ),
    ).toThrow(DomainRuleError);
  });
});

describe('copiedPlanName', () => {
  it('짧은 제목은 그대로 "(복사본)"을 붙인다', () => {
    expect(copiedPlanName('오사카 2박3일')).toBe('오사카 2박3일 (복사본)');
  });

  it(`긴 제목도 ${PLAN_NAME_MAX}자를 넘지 않는다`, () => {
    const name = copiedPlanName('가'.repeat(PLAN_NAME_MAX));
    expect(name.length).toBeLessThanOrEqual(PLAN_NAME_MAX);
    expect(name.endsWith(' (복사본)')).toBe(true);
  });
});
