import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Community } from '../community/entities/community.entity';
import { Plan } from '../plan/entities/plan.entity';
import { User } from '../user/entities/user.entity';

// 가입 추이를 보여줄 기간 — 한 달이면 주간 패턴까지 읽힌다
const TREND_DAYS = 30;
const TOP_CITY_LIMIT = 5;

export interface AdminStats {
  totalUsers: number;
  totalPlans: number;
  totalPosts: number;
  // 최근 7일 신규 가입 — 증감 추세를 한눈에 보기 위한 보조 지표
  newUsersThisWeek: number;
  signupTrend: { date: string; count: number }[];
  topCities: { cityName: string; planCount: number }[];
}

const DAYS_IN_WEEK = 7;

@Injectable()
export class AdminStatsService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Plan) private readonly planRepo: Repository<Plan>,
    @InjectRepository(Community)
    private readonly communityRepo: Repository<Community>,
  ) {}

  async getStats(): Promise<AdminStats> {
    const since = this.daysAgo(TREND_DAYS);

    // 지표를 병렬로 조회 — 서로 의존하지 않아 순차 실행할 이유가 없다
    const [
      totalUsers,
      totalPlans,
      totalPosts,
      newUsersThisWeek,
      trendRows,
      topCities,
    ] = await Promise.all([
      this.userRepo.count(),
      this.planRepo.count(),
      this.communityRepo.count(),
      this.countUsersSince(this.daysAgo(DAYS_IN_WEEK)),
      this.fetchSignupTrend(since),
      this.fetchTopCities(),
    ]);

    return {
      totalUsers,
      totalPlans,
      totalPosts,
      newUsersThisWeek,
      // 가입이 0건인 날은 쿼리 결과에 없으므로 빈 날짜를 채워 그래프가 끊기지 않게 한다
      signupTrend: this.fillMissingDates(trendRows, TREND_DAYS),
      topCities,
    };
  }

  private daysAgo(days: number): Date {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  private countUsersSince(since: Date): Promise<number> {
    return this.userRepo
      .createQueryBuilder('u')
      .where('u.created_at >= :since', { since })
      .getCount();
  }

  private async fetchSignupTrend(
    since: Date,
  ): Promise<{ date: string; count: number }[]> {
    const rows = await this.userRepo
      .createQueryBuilder('u')
      .select('DATE(u.created_at)', 'date')
      .addSelect('COUNT(*)', 'count')
      .where('u.created_at >= :since', { since })
      .groupBy('DATE(u.created_at)')
      .orderBy('DATE(u.created_at)', 'ASC')
      .getRawMany<{ date: string | Date; count: string }>();

    return rows.map((r) => ({
      date: this.toDateKey(r.date),
      count: Number(r.count),
    }));
  }

  // 드라이버가 DATE()를 Date 객체로 돌려줄 수 있어 문자열로 정규화한다
  private toDateKey(value: string | Date): string {
    if (value instanceof Date) {
      const offset = value.getTimezoneOffset() * 60_000;
      return new Date(value.getTime() - offset).toISOString().slice(0, 10);
    }
    return String(value).slice(0, 10);
  }

  private fillMissingDates(
    rows: { date: string; count: number }[],
    days: number,
  ): { date: string; count: number }[] {
    const found = new Map(rows.map((r) => [r.date, r.count]));
    const result: { date: string; count: number }[] = [];

    for (let i = days - 1; i >= 0; i--) {
      const d = this.daysAgo(i);
      const key = this.toDateKey(d);
      result.push({ date: key, count: found.get(key) ?? 0 });
    }
    return result;
  }

  // 실제 일정 수를 집계한다 — tb_city.plan_count는 갱신 누락 시 실제와 어긋날 수 있어 신뢰하지 않는다
  private async fetchTopCities(): Promise<
    { cityName: string; planCount: number }[]
  > {
    const rows = await this.planRepo
      .createQueryBuilder('p')
      .innerJoin('p.city', 'c')
      .select('c.city_name', 'cityName')
      .addSelect('COUNT(*)', 'planCount')
      .groupBy('c.city_num')
      .addGroupBy('c.city_name')
      // alias가 아닌 집계 SQL을 직접 넘긴다 — alias를 쓰면 TypeORM이 Entity 컬럼
      // 메타를 찾지 못해 'databaseName' 런타임 오류로 500이 난다 (nestjs.md)
      .orderBy('COUNT(*)', 'DESC')
      .limit(TOP_CITY_LIMIT)
      .getRawMany<{ cityName: string; planCount: string }>();

    return rows.map((r) => ({
      cityName: r.cityName,
      planCount: Number(r.planCount),
    }));
  }
}
