import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { Plan } from './entities/plan.entity';
import { DayPlan } from './entities/day-plan.entity';
import { City } from '../city/entities/city.entity';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { SavePlanDto } from './dto/save-plan.dto';
import { PexelsService } from '../city/pexels.service';
import { PlaceSearchService } from '../place-search/place-search.service';
import { AiConversationService } from '../ai-conversation/ai-conversation.service';
import { withoutMemos } from './domain/private-memo';
import { Itinerary } from './domain/itinerary';
import { TripPeriod } from './domain/trip-period';
import { copiedPlanName } from './domain/plan-name';

// 새 도시 등록용 외부 조회 결과 — 트랜잭션 전에 준비한다
interface NewCityDraft {
  imageUrl: string | null;
  lat: number;
  lng: number;
}

@Injectable()
export class PlanService {
  private readonly logger = new Logger(PlanService.name);

  constructor(
    @InjectRepository(Plan) private readonly planRepo: Repository<Plan>,
    @InjectRepository(DayPlan)
    private readonly dayPlanRepo: Repository<DayPlan>,
    private readonly pexels: PexelsService,
    private readonly placeSearch: PlaceSearchService,
    private readonly conversations: AiConversationService,
  ) {}

  // 새 도시 등록에 필요한 외부 조회(대표 이미지·좌표)를 트랜잭션 '전'에 끝낸다.
  // 트랜잭션 안에서 외부 API를 부르면 응답을 기다리는 동안 DB 트랜잭션·락이 열려 있다.
  // 이미 있는 도시면 조회하지 않는다(null) — 등록 여부 최종 판단은 트랜잭션 안 resolveCity가 한다
  private async prepareNewCity(dto: SavePlanDto): Promise<NewCityDraft | null> {
    if (dto.cityNum || !dto.cityName || !dto.country) return null;
    const existing = await this.planRepo.manager.findOne(City, {
      where: { cityName: dto.cityName, country: dto.country },
    });
    if (existing) return null;

    // 도시 좌표는 도시명으로 geocode한 값을 우선한다. 클라이언트가 보내는 cityLat/Lng는
    // 저장 시점의 '지도 중심'이라, 검색이 엉뚱한 곳(예: 시즈오카 검색 → 도쿄 디즈니랜드)으로
    // 지도를 옮겨 놓은 상태면 그 좌표가 도시 좌표로 굳어 이후 모든 도시 진입 검색이 틀어졌다.
    // geocode 실패 시에만 클라이언트 좌표로 폴백한다
    const [imageUrl, geo] = await Promise.all([
      this.pexels.fetchCityImageUrl(dto.cityName, dto.country),
      this.placeSearch.geocodeCity(`${dto.cityName}, ${dto.country}`),
    ]);
    return {
      imageUrl,
      lat: geo?.lat ?? dto.cityLat ?? 0,
      lng: geo?.lng ?? dto.cityLng ?? 0,
    };
  }

  // cityNum이 있으면 그대로 사용, 없으면 cityName+country로 도시를 조회하고 없으면 새로 생성.
  // 외부 조회 결과(draft)는 트랜잭션 밖에서 미리 받아 온다 — 이 함수는 DB 작업만 한다
  private async resolveCity(
    em: EntityManager,
    dto: SavePlanDto,
    draft: NewCityDraft | null,
  ): Promise<{ cityNum: number } | null> {
    if (dto.cityNum) return { cityNum: dto.cityNum };

    if (!dto.cityName || !dto.country) return null;

    // 트랜잭션 안에서 한 번 더 확인 — 사전 조회 이후 다른 요청이 먼저 만들었을 수 있다
    const existing = await em.findOne(City, {
      where: { cityName: dto.cityName, country: dto.country },
    });
    if (existing) return { cityNum: existing.cityNum };

    const created = await em.save(
      City,
      em.create(City, {
        cityName: dto.cityName,
        country: dto.country,
        // draft가 없는 드문 경우(사전 조회 땐 있던 도시가 사이에 삭제됨)는 클라이언트 좌표로
        lat: draft?.lat ?? dto.cityLat ?? 0,
        lng: draft?.lng ?? dto.cityLng ?? 0,
        imageUrl: draft?.imageUrl ?? null,
      }),
    );
    return { cityNum: created.cityNum };
  }

  // 정규화된 일정(Itinerary)을 저장용 엔티티로 — 저장·수정·복제가 같은 변환을 쓴다
  private toDayPlanEntities(
    em: EntityManager,
    plan: Plan,
    itinerary: Itinerary,
  ): DayPlan[] {
    return itinerary.stops.map((stop) => em.create(DayPlan, { plan, ...stop }));
  }

  findAllByUser(userNum: number): Promise<Plan[]> {
    return this.planRepo.find({
      where: { user: { userNum } },
      relations: ['city', 'dayPlans'],
      order: { updatedAt: 'DESC' },
    });
  }

  // 공개 일정 목록 — is_public=1인 플랜을 저장순(최신) 또는 장소수순으로 반환
  // 두 단계로 나눈다: ① 정렬·개수 제한만 걸린 id 조회 ② 그 id의 일정을 관계와 함께 조회.
  // 관계 조인(dayPlans) + take + 서브쿼리 orderBy를 한 쿼리에 넣으면 TypeORM이 페이지용 쿼리를 만들며
  // 서브쿼리를 별칭으로 해석해 "alias was not found"로 실패했다('장소 많은순' 클릭 시 목록이 사라짐)
  async findPublic(
    sort: 'latest' | 'places' = 'latest',
    limit = 20,
    cityNum?: number,
  ): Promise<Plan[]> {
    const idQb = this.planRepo
      .createQueryBuilder('p')
      .select('p.plan_num', 'id')
      .where('p.is_public = 1');
    if (cityNum) idQb.andWhere('p.city_num = :cityNum', { cityNum });
    if (sort === 'places') {
      idQb
        .addSelect(
          '(SELECT COUNT(*) FROM tb_day_plan dp WHERE dp.plan_num = p.plan_num)',
          'place_count',
        )
        .orderBy('place_count', 'DESC')
        .addOrderBy('p.updated_at', 'DESC');
    } else {
      idQb.orderBy('p.updated_at', 'DESC');
    }
    const ids = (await idQb.limit(limit).getRawMany<{ id: number }>()).map(
      (r) => Number(r.id),
    );
    if (ids.length === 0) return [];

    const plans = await this.planRepo.find({
      where: { planNum: In(ids) },
      relations: ['city', 'user', 'dayPlans'],
    });
    plans.forEach((p) => withoutMemos(p.dayPlans));
    // IN 조회는 순서를 보장하지 않는다 — ①의 정렬 순서로 되돌린다
    const order = new Map(ids.map((id, i) => [id, i]));
    return plans.sort(
      (a, b) => (order.get(a.planNum) ?? 0) - (order.get(b.planNum) ?? 0),
    );
  }

  // 읽기전용 단건 조회 — 공개 일정이면 누구나 접근 가능
  async findOnePublic(planNum: number): Promise<Plan> {
    const plan = await this.planRepo.findOne({
      where: { planNum },
      relations: ['user', 'city', 'dayPlans'],
    });
    if (!plan) throw new NotFoundException('일정을 찾을 수 없습니다');
    if (!plan.isPublic) throw new ForbiddenException('비공개 일정입니다');
    // 공개 화면은 작성자 본인이 봐도 메모를 싣지 않는다 — 서비스 워커가 이 응답을 기기에 보관한다
    withoutMemos(plan.dayPlans);

    // dayPlans 날짜·순서 정렬
    plan.dayPlans.sort((a, b) => {
      if (a.planDate !== b.planDate) return a.planDate < b.planDate ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    });
    return plan;
  }

  async findOne(planNum: number, userNum: number): Promise<Plan> {
    const plan = await this.planRepo.findOne({
      where: { planNum },
      // user를 함께 로드해야 소유자 검사(plan.user.userNum)가 가능
      relations: ['user', 'city', 'dayPlans'],
    });
    if (!plan) throw new NotFoundException('일정을 찾을 수 없습니다');
    if (plan.user.userNum !== userNum) {
      if (!plan.isPublic) throw new ForbiddenException('접근 권한이 없습니다');
      withoutMemos(plan.dayPlans);
    }
    return plan;
  }

  async create(userNum: number, dto: CreatePlanDto): Promise<Plan> {
    const plan = this.planRepo.create({
      user: { userNum },
      city: dto.cityNum ? { cityNum: dto.cityNum } : null,
      planName: dto.planName,
      startDate: dto.startDate ?? null,
      endDate: dto.endDate ?? null,
    });
    return this.planRepo.save(plan);
  }

  async update(
    planNum: number,
    userNum: number,
    dto: UpdatePlanDto,
  ): Promise<Plan> {
    const plan = await this.planRepo.findOne({
      where: { planNum },
      relations: ['user'],
    });
    if (!plan) throw new NotFoundException('일정을 찾을 수 없습니다');
    if (plan.user.userNum !== userNum)
      throw new ForbiddenException('수정 권한이 없습니다');

    Object.assign(plan, {
      ...(dto.planName !== undefined && { planName: dto.planName }),
      ...(dto.cityNum !== undefined && { city: { cityNum: dto.cityNum } }),
      ...(dto.startDate !== undefined && { startDate: dto.startDate }),
      ...(dto.endDate !== undefined && { endDate: dto.endDate }),
      ...(dto.isPublic !== undefined && { isPublic: dto.isPublic }),
    });
    return this.planRepo.save(plan);
  }

  async remove(planNum: number, userNum: number): Promise<void> {
    const plan = await this.planRepo.findOne({
      where: { planNum },
      relations: ['user', 'city'],
    });
    if (!plan) throw new NotFoundException('일정을 찾을 수 없습니다');
    if (plan.user.userNum !== userNum)
      throw new ForbiddenException('삭제 권한이 없습니다');
    await this.planRepo.remove(plan);
    // 그 일정의 챗봇 대화도 지운다. MongoDB라 같은 트랜잭션에 못 묶는다 — 실패해도 일정 삭제는 끝난 것으로 둔다
    // (일정 번호는 다시 쓰이지 않아 남은 대화는 누구에게도 보이지 않는다)
    try {
      await this.conversations.removeByPlan(planNum);
    } catch (err) {
      this.logger.warn(
        `일정 ${planNum} 대화 삭제 실패 — ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // 기존 일정 수정 — 헤더 업데이트 + 기존 dayPlans 전체 교체 (트랜잭션)
  async updateFull(
    planNum: number,
    userNum: number,
    dto: SavePlanDto,
  ): Promise<Plan> {
    const cityDraft = await this.prepareNewCity(dto);
    return this.planRepo.manager.transaction(async (em) => {
      const plan = await em.findOne(Plan, {
        where: { planNum },
        relations: ['user'],
      });
      if (!plan) throw new NotFoundException('일정을 찾을 수 없습니다');
      if (plan.user.userNum !== userNum)
        throw new ForbiddenException('수정 권한이 없습니다');

      // 기간은 '이번 요청 값 → 없으면 기존 값'으로 확정한 뒤 검증한다.
      // 일정 규칙 검증(Itinerary)은 어떤 쓰기보다 먼저 — 위반이면 아무것도 바뀌지 않는다
      const period = TripPeriod.of(
        dto.startDate !== undefined ? dto.startDate : plan.startDate,
        dto.endDate !== undefined ? dto.endDate : plan.endDate,
      );
      const itinerary = Itinerary.from(dto.dayPlans, period);

      // 플랜 헤더 업데이트
      plan.planName = dto.planName;
      const cityRef = await this.resolveCity(em, dto, cityDraft);
      plan.city = cityRef ? ({ cityNum: cityRef.cityNum } as City) : null;
      plan.startDate = period.start;
      plan.endDate = period.end;
      if (dto.isPublic !== undefined) plan.isPublic = dto.isPublic ? 1 : 0;
      const savedPlan = await em.save(Plan, plan);

      // 기존 dayPlans 전체 삭제 후 새 항목 삽입
      await em.delete(DayPlan, { plan: { planNum } });
      if (itinerary.size > 0) {
        await em.save(
          DayPlan,
          this.toDayPlanEntities(em, savedPlan, itinerary),
        );
      }

      this.logger.log(
        `일정 수정 — plan:${savedPlan.planNum} user:${userNum} (${itinerary.size}개 장소)`,
      );
      return savedPlan;
    });
  }

  // 공개 일정을 내 일정으로 깊은 복사 — 원본과 독립된 새 plan 생성
  async clone(planNum: number, userNum: number): Promise<{ planNum: number }> {
    const source = await this.planRepo.findOne({
      where: { planNum },
      relations: ['city', 'dayPlans'],
    });
    if (!source) throw new NotFoundException('일정을 찾을 수 없습니다');
    if (!source.isPublic) throw new ForbiddenException('비공개 일정입니다');
    // 남의 메모는 가져가지 않는다
    withoutMemos(source.dayPlans);

    return this.planRepo.manager.transaction(async (em) => {
      const newPlan = em.create(Plan, {
        user: { userNum },
        city: source.city ? { cityNum: source.city.cityNum } : null,
        // 원본 제목 끝에 "(복사본)" — 내 일정 목록에서 구분 가능하도록
        planName: copiedPlanName(source.planName),
        startDate: source.startDate,
        endDate: source.endDate,
        // 가져온 일정은 비공개로 시작 — 본인이 다시 공개 토글
        isPublic: 0,
      });
      const saved = await em.save(Plan, newPlan);

      if (source.dayPlans?.length) {
        // 원본을 같은 규칙으로 정규화해 복사. 기간 검증은 하지 않는다(열린 기간) —
        // 규칙이 생기기 전에 저장된 공개 일정도 가져올 수 있어야 하므로
        const itinerary = Itinerary.from(source.dayPlans, TripPeriod.of());
        await em.save(DayPlan, this.toDayPlanEntities(em, saved, itinerary));
      }

      this.logger.log(
        `일정 복제 — source:${planNum} → new:${saved.planNum} user:${userNum}`,
      );
      return { planNum: saved.planNum };
    });
  }

  // 플랜 헤더 + 전체 dayPlans를 트랜잭션으로 한 번에 저장
  async saveFull(userNum: number, dto: SavePlanDto): Promise<Plan> {
    // 일정 규칙 검증이 가장 먼저 — 위반이면 외부 조회도 트랜잭션도 시작하지 않는다
    const period = TripPeriod.of(dto.startDate, dto.endDate);
    const itinerary = Itinerary.from(dto.dayPlans, period);
    const cityDraft = await this.prepareNewCity(dto);
    return this.planRepo.manager.transaction(async (em) => {
      const cityRef = await this.resolveCity(em, dto, cityDraft);
      const plan = em.create(Plan, {
        user: { userNum },
        city: cityRef,
        planName: dto.planName,
        startDate: period.start,
        endDate: period.end,
        isPublic: dto.isPublic ? 1 : 0,
      });
      const savedPlan = await em.save(Plan, plan);

      if (itinerary.size > 0) {
        await em.save(
          DayPlan,
          this.toDayPlanEntities(em, savedPlan, itinerary),
        );
      }

      this.logger.log(
        `일정 저장 — plan:${savedPlan.planNum} user:${userNum} (${itinerary.size}개 장소)`,
      );
      return savedPlan;
    });
  }
}
