import { DomainRuleError } from '../../common/domain-rule.error';

// 여행 기간 최대 일수 — 클라이언트 AI 생성 상한(15일)보다 넉넉하게, 비정상 입력만 막는다
export const MAX_TRIP_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// 'YYYY-MM-DD' 또는 ISO datetime → 'YYYY-MM-DD' (DB date 컬럼과 같은 단위로 비교)
export const toDateOnly = (value: string): string => value.slice(0, 10);

// 값 객체 — 여행 기간. 시작·종료가 둘 다 있을 때만 순서·길이를 검증한다
// (예전 일정은 날짜 없이 저장된 경우가 있어 '없음'도 유효한 상태다)
export class TripPeriod {
  private constructor(
    readonly start: string | null,
    readonly end: string | null,
  ) {}

  static of(start?: string | null, end?: string | null): TripPeriod {
    const s = start ? toDateOnly(start) : null;
    const e = end ? toDateOnly(end) : null;
    if (s && e) {
      if (s > e) {
        throw new DomainRuleError('여행 종료일이 시작일보다 빠를 수 없습니다');
      }
      const days = (Date.parse(e) - Date.parse(s)) / DAY_MS + 1;
      if (days > MAX_TRIP_DAYS) {
        throw new DomainRuleError(
          `여행 기간은 최대 ${MAX_TRIP_DAYS}일까지 저장할 수 있습니다`,
        );
      }
    }
    return new TripPeriod(s, e);
  }

  // 기간 밖 날짜인지 — 기간이 한쪽이라도 비어 있으면 그 방향은 제한하지 않는다
  contains(date: string): boolean {
    const d = toDateOnly(date);
    if (this.start && d < this.start) return false;
    if (this.end && d > this.end) return false;
    return true;
  }
}
