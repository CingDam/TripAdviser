import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { City } from './entities/city.entity';
import { Plan } from '../plan/entities/plan.entity';
import { CreateCityDto } from './dto/create-city.dto';
import { PexelsService } from './pexels.service';

const PLAN_COUNT_SQL =
  '(SELECT COUNT(*) FROM tb_plan p WHERE p.city_num = c.city_num)';

@Injectable()
export class CityService {
  private readonly logger = new Logger(CityService.name);

  constructor(
    @InjectRepository(City) private readonly cityRepo: Repository<City>,
    @InjectRepository(Plan) private readonly planRepo: Repository<Plan>,
    private readonly pexels: PexelsService,
  ) {}

  // 도시별 실제 일정 수 — 조인 없이 서브쿼리라 raw 행과 엔티티 순서가 1:1로 맞는다
  private withPlanCount(
    qb: SelectQueryBuilder<City>,
  ): SelectQueryBuilder<City> {
    return qb.addSelect(PLAN_COUNT_SQL, 'planCountLive');
  }

  async findAll(): Promise<City[]> {
    try {
      // tb_city.plan_count 컬럼은 일정 저장·삭제 때 갱신하지 않아 항상 0이었다 — 응답의 planCount는
      // tb_plan 실시간 집계로 덮어쓴다. loadRelationCountAndMap은 같은 이름의 컬럼 값에 다시 덮여 0이 남아
      // 집계를 raw로 받아 직접 채운다
      const { entities, raw } = await this.withPlanCount(
        this.cityRepo.createQueryBuilder('c'),
      )
        .orderBy(PLAN_COUNT_SQL, 'DESC')
        .getRawAndEntities<{ planCountLive: string }>();
      const cities = entities.map((city, i) => ({
        ...city,
        planCount: Number(raw[i]?.planCountLive ?? 0),
      }));
      this.logger.log(`도시 목록 조회 성공 — ${cities.length}개`);
      return cities;
    } catch (error: unknown) {
      this.logger.error(
        '도시 목록 조회 실패',
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  async findOne(cityNum: number): Promise<City> {
    try {
      // planCount는 findAll과 같이 실제 일정 수로 채운다
      const { entities, raw } = await this.withPlanCount(
        this.cityRepo.createQueryBuilder('c'),
      )
        .where('c.cityNum = :cityNum', { cityNum })
        .getRawAndEntities<{ planCountLive: string }>();
      const city = entities[0];
      if (!city) throw new NotFoundException('도시를 찾을 수 없습니다');
      return { ...city, planCount: Number(raw[0]?.planCountLive ?? 0) };
    } catch (error: unknown) {
      this.logger.error(
        `도시 단건 조회 실패 cityNum=${cityNum}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  async create(dto: CreateCityDto): Promise<City> {
    const existing = await this.cityRepo.findOne({
      where: { cityName: dto.cityName, country: dto.country },
    });
    if (existing) {
      throw new ConflictException(
        `이미 등록된 도시입니다 — ${dto.cityName}, ${dto.country}`,
      );
    }

    // Pexels에서 도시 대표 이미지 자동 검색 — 실패해도 도시 생성은 진행
    const imageUrl = await this.pexels.fetchCityImageUrl(
      dto.cityName,
      dto.country,
    );

    if (imageUrl) {
      this.logger.log(`Pexels 이미지 연결 — ${dto.cityName}: ${imageUrl}`);
    } else {
      this.logger.warn(
        `Pexels 이미지 없음 — ${dto.cityName}, image_url=null로 저장`,
      );
    }

    const city = this.cityRepo.create({ ...dto, imageUrl });
    const saved = await this.cityRepo.save(city);
    this.logger.log(
      `도시 생성 완료 — cityNum=${saved.cityNum} name=${saved.cityName}`,
    );
    return saved;
  }

  // 대표 사진 다시 받기(관리자) — 예전 한글 검색으로 엉뚱한 사진이 붙은 도시를 고친다.
  // 새 사진을 못 받으면 기존 사진을 지우지 않고 그대로 둔다
  async refreshImage(cityNum: number): Promise<City> {
    const city = await this.cityRepo.findOne({ where: { cityNum } });
    if (!city) throw new NotFoundException('도시를 찾을 수 없습니다');

    const imageUrl = await this.pexels.fetchCityImageUrl(
      city.cityName,
      city.country,
    );
    if (!imageUrl) return city;

    city.imageUrl = imageUrl;
    return this.cityRepo.save(city);
  }

  // 전체 도시 사진 다시 받기 — Pexels 시간당 한도(200회)를 넘지 않게 순서대로 한 곳씩
  async refreshAllImages(): Promise<{ updated: number; total: number }> {
    const cities = await this.cityRepo.find();
    let updated = 0;
    for (const city of cities) {
      const imageUrl = await this.pexels.fetchCityImageUrl(
        city.cityName,
        city.country,
      );
      if (!imageUrl || imageUrl === city.imageUrl) continue;
      city.imageUrl = imageUrl;
      await this.cityRepo.save(city);
      updated += 1;
    }
    return { updated, total: cities.length };
  }
}
