import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PlanService } from './plan.service';
import { Plan } from './entities/plan.entity';
import { DayPlan } from './entities/day-plan.entity';
import { City } from '../city/entities/city.entity';
import { PexelsService } from '../city/pexels.service';
import { PlaceSearchService } from '../place-search/place-search.service';
import { AiConversationService } from '../ai-conversation/ai-conversation.service';
import { DomainRuleError } from '../common/domain-rule.error';
import { SavePlanDto } from './dto/save-plan.dto';

const OWNER = 1;
const OTHER_USER = 99;

// 트랜잭션 콜백에 주입할 가짜 EntityManager — em.save는 인자를 그대로 돌려주되
// Plan 저장 시에는 planNum이 생긴 것처럼 흉내낸다 (실제 DB의 AI 컬럼 대체)
const mockEntityManager = () => ({
  findOne: jest.fn(),
  create: jest.fn((_entity: unknown, data: unknown) => data),
  save: jest.fn((_entity: unknown, data: unknown) => data),
  delete: jest.fn(),
});

const mockPlanRepo = (em: ReturnType<typeof mockEntityManager>) => ({
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn((data: unknown) => data),
  save: jest.fn((data: unknown) => data),
  remove: jest.fn(),
  createQueryBuilder: jest.fn(),
  // manager.transaction은 콜백을 즉시 실행해 가짜 em을 넘긴다 —
  // 실제 트랜잭션 없이 콜백 내부 로직(소유권 검사·삭제 후 삽입)만 검증하기 위함
  manager: {
    transaction: jest.fn((cb: (em: unknown) => unknown) => cb(em)),
    // 트랜잭션 밖 사전 조회(prepareNewCity)도 같은 가짜 em으로 응답한다
    findOne: jest.fn(
      (...args: unknown[]): unknown => em.findOne(...args) as unknown,
    ),
  },
});

const mockDayPlanRepo = () => ({
  find: jest.fn(),
  save: jest.fn(),
  delete: jest.fn(),
});

const mockPexels = () => ({
  fetchCityImageUrl: jest.fn().mockResolvedValue(null),
});

const baseSaveDto = (over: Partial<SavePlanDto> = {}): SavePlanDto =>
  ({
    planName: '도쿄 여행',
    dayPlans: [],
    ...over,
  }) as SavePlanDto;

describe('PlanService', () => {
  let service: PlanService;
  let planRepo: ReturnType<typeof mockPlanRepo>;
  let em: ReturnType<typeof mockEntityManager>;
  let pexels: ReturnType<typeof mockPexels>;
  let placeSearch: { geocodeCity: jest.Mock };
  let conversations: { removeByPlan: jest.Mock };

  beforeEach(async () => {
    em = mockEntityManager();
    conversations = { removeByPlan: jest.fn().mockResolvedValue(undefined) };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlanService,
        {
          provide: getRepositoryToken(Plan),
          useFactory: () => mockPlanRepo(em),
        },
        { provide: getRepositoryToken(DayPlan), useFactory: mockDayPlanRepo },
        { provide: PexelsService, useFactory: mockPexels },
        {
          provide: PlaceSearchService,
          useValue: { geocodeCity: jest.fn().mockResolvedValue(null) },
        },
        { provide: AiConversationService, useValue: conversations },
      ],
    }).compile();

    service = module.get<PlanService>(PlanService);
    planRepo = module.get(getRepositoryToken(Plan));
    pexels = module.get(PexelsService);
    placeSearch = module.get(PlaceSearchService);
  });

  // ── 소유권 검사 ────────────────────────────────────────────────────────────
  // 남의 일정을 수정·삭제할 수 없어야 한다. 이 검사가 빠지면 planNum만 바꿔
  // 타인의 일정을 조작할 수 있는 권한 취약점이 된다

  describe('findOne', () => {
    it('일정이 없으면 NotFoundException을 던진다', async () => {
      planRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne(1, OWNER)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('타인의 비공개 일정이면 ForbiddenException을 던진다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
        isPublic: 0,
      });
      await expect(service.findOne(1, OTHER_USER)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('타인의 일정이어도 공개 상태면 조회할 수 있다', async () => {
      const plan = { planNum: 1, user: { userNum: OWNER }, isPublic: 1 };
      planRepo.findOne.mockResolvedValue(plan);
      await expect(service.findOne(1, OTHER_USER)).resolves.toBe(plan);
    });

    // 메모에는 예약 번호 같은 개인 정보가 들어간다 — 공개 일정이라도 남에게 내보내면 안 된다
    it('타인이 공개 일정을 보면 장소 메모를 지운다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
        isPublic: 1,
        dayPlans: [{ planDate: '2026-01-01', sortOrder: 0, memo: '예약 1234' }],
      });
      const plan = await service.findOne(1, OTHER_USER);
      expect(plan.dayPlans[0].memo).toBeNull();
    });

    it('작성자 본인에게는 장소 메모를 그대로 준다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
        isPublic: 1,
        dayPlans: [{ planDate: '2026-01-01', sortOrder: 0, memo: '예약 1234' }],
      });
      const plan = await service.findOne(1, OWNER);
      expect(plan.dayPlans[0].memo).toBe('예약 1234');
    });
  });

  describe('update', () => {
    it('소유자가 아니면 ForbiddenException을 던지고 저장하지 않는다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
      });
      await expect(service.update(1, OTHER_USER, {})).rejects.toThrow(
        ForbiddenException,
      );
      expect(planRepo.save).not.toHaveBeenCalled();
    });

    it('undefined 필드는 덮어쓰지 않는다', async () => {
      const plan = {
        planNum: 1,
        user: { userNum: OWNER },
        planName: '기존이름',
        startDate: '2026-01-01',
      };
      planRepo.findOne.mockResolvedValue(plan);

      await service.update(1, OWNER, { planName: '새이름' });

      // planName만 바뀌고 startDate는 기존 값이 유지돼야 한다
      expect(plan.planName).toBe('새이름');
      expect(plan.startDate).toBe('2026-01-01');
    });
  });

  describe('remove', () => {
    it('소유자가 아니면 ForbiddenException을 던지고 삭제하지 않는다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
      });
      await expect(service.remove(1, OTHER_USER)).rejects.toThrow(
        ForbiddenException,
      );
      expect(planRepo.remove).not.toHaveBeenCalled();
      expect(conversations.removeByPlan).not.toHaveBeenCalled();
    });

    it('일정을 지우면 그 일정의 챗봇 대화도 지운다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
      });
      await service.remove(1, OWNER);
      expect(planRepo.remove).toHaveBeenCalled();
      expect(conversations.removeByPlan).toHaveBeenCalledWith(1);
    });

    it('대화 삭제가 실패해도 일정 삭제는 성공으로 끝난다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
      });
      conversations.removeByPlan.mockRejectedValue(new Error('mongo down'));
      await expect(service.remove(1, OWNER)).resolves.toBeUndefined();
    });
  });

  // ── findOnePublic ─────────────────────────────────────────────────────────

  describe('findOnePublic', () => {
    it('비공개 일정이면 ForbiddenException을 던진다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        isPublic: 0,
        dayPlans: [],
      });
      await expect(service.findOnePublic(1)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('dayPlans를 날짜 → sortOrder 순으로 정렬해 반환한다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        isPublic: 1,
        dayPlans: [
          { planDate: '2026-01-02', sortOrder: 0 },
          { planDate: '2026-01-01', sortOrder: 1 },
          { planDate: '2026-01-01', sortOrder: 0 },
        ],
      });

      const result = await service.findOnePublic(1);

      expect(
        result.dayPlans.map((d) => `${d.planDate}#${d.sortOrder}`),
      ).toEqual(['2026-01-01#0', '2026-01-01#1', '2026-01-02#0']);
    });
  });

  // ── resolveCity (find-or-create) ──────────────────────────────────────────
  // saveFull을 통해 간접 검증한다 — private 메서드를 직접 호출하지 않기 위함

  describe('saveFull — 도시 find-or-create', () => {
    it('cityNum이 있으면 도시를 조회·생성하지 않는다', async () => {
      await service.saveFull(OWNER, baseSaveDto({ cityNum: 5 }));

      expect(em.findOne).not.toHaveBeenCalledWith(City, expect.anything());
      expect(pexels.fetchCityImageUrl).not.toHaveBeenCalled();
    });

    it('cityName·country가 모두 없으면 city를 null로 저장한다', async () => {
      await service.saveFull(OWNER, baseSaveDto());

      const savedPlan = em.save.mock.calls.find((c) => c[0] === Plan)?.[1] as {
        city: unknown;
      };
      expect(savedPlan.city).toBeNull();
    });

    it('기존 도시가 있으면 새로 생성하지 않고 재사용한다', async () => {
      em.findOne.mockResolvedValue({ cityNum: 7 });

      await service.saveFull(
        OWNER,
        baseSaveDto({ cityName: '도쿄', country: '일본' }),
      );

      // 이미 있는 도시이므로 Pexels 이미지 조회(외부 API 호출)도 일어나면 안 된다
      expect(pexels.fetchCityImageUrl).not.toHaveBeenCalled();
      expect(em.save).not.toHaveBeenCalledWith(City, expect.anything());
    });

    it('신규 도시면 Pexels 이미지를 붙여 생성한다', async () => {
      em.findOne.mockResolvedValue(null);
      pexels.fetchCityImageUrl.mockResolvedValue('https://img/tokyo.jpg');

      await service.saveFull(
        OWNER,
        baseSaveDto({ cityName: '도쿄', country: '일본', cityLat: 35.6 }),
      );

      expect(pexels.fetchCityImageUrl).toHaveBeenCalledWith('도쿄', '일본');
      const createdCity = em.create.mock.calls.find(
        (c) => c[0] === City,
      )?.[1] as Record<string, unknown>;
      expect(createdCity).toMatchObject({
        cityName: '도쿄',
        country: '일본',
        lat: 35.6,
        imageUrl: 'https://img/tokyo.jpg',
      });
    });

    it('일정 규칙 위반이면 외부 조회·트랜잭션 없이 바로 거부한다', async () => {
      await expect(
        service.saveFull(
          1,
          baseSaveDto({
            cityName: '시즈오카',
            country: '일본',
            startDate: '2026-12-01',
            endDate: '2026-12-02',
            dayPlans: [{ planDate: '2026-12-05', sortOrder: 0 }],
          }),
        ),
      ).rejects.toThrow(DomainRuleError);
      expect(pexels.fetchCityImageUrl).not.toHaveBeenCalled();
      expect(planRepo.manager.transaction).not.toHaveBeenCalled();
    });

    it('신규 도시의 외부 조회(Pexels·geocode)는 트랜잭션 시작 전에 끝난다', async () => {
      em.findOne.mockResolvedValue(null);
      pexels.fetchCityImageUrl.mockResolvedValue('https://img/x.jpg');

      await service.saveFull(
        1,
        baseSaveDto({ cityName: '시즈오카', country: '일본' }),
      );

      const pexelsAt = pexels.fetchCityImageUrl.mock.invocationCallOrder[0];
      const geocodeAt = placeSearch.geocodeCity.mock.invocationCallOrder[0];
      const txAt = planRepo.manager.transaction.mock.invocationCallOrder[0];
      expect(pexelsAt).toBeLessThan(txAt);
      expect(geocodeAt).toBeLessThan(txAt);
    });

    it('좌표가 없으면 0으로 채운다', async () => {
      em.findOne.mockResolvedValue(null);

      await service.saveFull(
        OWNER,
        baseSaveDto({ cityName: '미지의도시', country: '어딘가' }),
      );

      const createdCity = em.create.mock.calls.find(
        (c) => c[0] === City,
      )?.[1] as Record<string, unknown>;
      expect(createdCity).toMatchObject({ lat: 0, lng: 0 });
    });
  });

  // ── saveFull / updateFull 트랜잭션 ────────────────────────────────────────

  describe('saveFull', () => {
    it('dayPlans가 비어있으면 DayPlan을 저장하지 않는다', async () => {
      await service.saveFull(OWNER, baseSaveDto({ dayPlans: [] }));

      expect(em.save).not.toHaveBeenCalledWith(DayPlan, expect.anything());
    });

    it('isPublic 불리언을 tinyint(0/1)로 변환해 저장한다', async () => {
      await service.saveFull(OWNER, baseSaveDto({ isPublic: true }));

      const savedPlan = em.save.mock.calls.find((c) => c[0] === Plan)?.[1] as {
        isPublic: number;
      };
      expect(savedPlan.isPublic).toBe(1);
    });

    it('dayPlans의 누락 필드를 null로 채워 저장한다', async () => {
      await service.saveFull(
        OWNER,
        baseSaveDto({
          dayPlans: [{ planDate: '2026-01-01', sortOrder: 0 }],
        } as Partial<SavePlanDto>),
      );

      const createdDayPlan = em.create.mock.calls.find(
        (c) => c[0] === DayPlan,
      )?.[1] as Record<string, unknown>;
      expect(createdDayPlan).toMatchObject({
        planDate: '2026-01-01',
        placeId: null,
        locationName: null,
        lat: null,
      });
    });
  });

  describe('updateFull', () => {
    it('소유자가 아니면 ForbiddenException을 던지고 기존 dayPlans를 지우지 않는다', async () => {
      em.findOne.mockResolvedValue({ planNum: 1, user: { userNum: OWNER } });

      await expect(
        service.updateFull(1, OTHER_USER, baseSaveDto()),
      ).rejects.toThrow(ForbiddenException);

      // 권한 검사가 삭제보다 먼저 일어나야 한다 — 순서가 뒤바뀌면 남의 일정이 지워진다
      expect(em.delete).not.toHaveBeenCalled();
    });

    it('저장된 기간 밖 날짜가 오면 기존 일정을 건드리지 않고 거부한다', async () => {
      // 이번 요청에 기간이 없으면 기존 기간(12/1~12/2)으로 검증한다
      em.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
        startDate: '2026-12-01',
        endDate: '2026-12-02',
      });

      await expect(
        service.updateFull(
          1,
          OWNER,
          baseSaveDto({ dayPlans: [{ planDate: '2026-12-09', sortOrder: 0 }] }),
        ),
      ).rejects.toThrow(DomainRuleError);
      expect(em.save).not.toHaveBeenCalled();
      expect(em.delete).not.toHaveBeenCalled();
    });

    it('일정이 없으면 NotFoundException을 던진다', async () => {
      em.findOne.mockResolvedValue(null);

      await expect(service.updateFull(1, OWNER, baseSaveDto())).rejects.toThrow(
        NotFoundException,
      );
    });

    it('기존 dayPlans를 삭제한 뒤 새 항목을 삽입한다', async () => {
      em.findOne.mockResolvedValue({
        planNum: 1,
        user: { userNum: OWNER },
        planName: '기존',
      });

      await service.updateFull(
        1,
        OWNER,
        baseSaveDto({
          dayPlans: [{ planDate: '2026-01-01', sortOrder: 0 }],
        } as Partial<SavePlanDto>),
      );

      expect(em.delete).toHaveBeenCalledWith(DayPlan, {
        plan: { planNum: 1 },
      });
      expect(em.save).toHaveBeenCalledWith(DayPlan, expect.any(Array));
    });
  });

  // ── clone ─────────────────────────────────────────────────────────────────

  describe('clone', () => {
    it('비공개 일정은 복제할 수 없다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        isPublic: 0,
        dayPlans: [],
      });
      await expect(service.clone(1, OTHER_USER)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('복제본은 비공개로 시작하고 제목에 (복사본)이 붙는다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        isPublic: 1,
        planName: '도쿄 여행',
        city: { cityNum: 3 },
        startDate: '2026-01-01',
        endDate: '2026-01-03',
        dayPlans: [],
      });

      await service.clone(1, OTHER_USER);

      const newPlan = em.create.mock.calls.find((c) => c[0] === Plan)?.[1] as {
        planName: string;
        isPublic: number;
        user: { userNum: number };
      };
      expect(newPlan.planName).toBe('도쿄 여행 (복사본)');
      expect(newPlan.isPublic).toBe(0);
      // 복제본의 소유자는 원본 작성자가 아니라 복제를 요청한 사용자여야 한다
      expect(newPlan.user.userNum).toBe(OTHER_USER);
    });

    it('원본의 dayPlans를 함께 복사한다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        isPublic: 1,
        planName: '도쿄 여행',
        city: null,
        dayPlans: [
          { planDate: '2026-01-01', sortOrder: 0, placeId: 'a' },
          { planDate: '2026-01-01', sortOrder: 1, placeId: 'b' },
        ],
      });

      await service.clone(1, OTHER_USER);

      const clonedDayPlans = em.save.mock.calls.find(
        (c) => c[0] === DayPlan,
      )?.[1] as unknown[];
      expect(clonedDayPlans).toHaveLength(2);
    });

    it('원본 작성자의 장소 메모는 복사하지 않는다', async () => {
      planRepo.findOne.mockResolvedValue({
        planNum: 1,
        isPublic: 1,
        planName: '도쿄 여행',
        city: null,
        dayPlans: [
          { planDate: '2026-01-01', sortOrder: 0, placeId: 'a', memo: '비밀' },
        ],
      });

      await service.clone(1, OTHER_USER);

      const created = em.create.mock.calls
        .filter((c) => c[0] === DayPlan)
        .map((c) => c[1] as { memo: string | null });
      expect(created).toHaveLength(1);
      expect(created[0].memo).toBeNull();
    });
  });
});
