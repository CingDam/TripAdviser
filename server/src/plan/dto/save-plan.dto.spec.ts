// class-validator 데코레이터는 Reflect.getMetadata에 의존한다.
// 다른 spec은 @nestjs/testing이 간접 로드하지만 DTO만 쓰는 이 파일은 직접 임포트해야 한다
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SavePlanDto } from './save-plan.dto';
import { CreatePlanDto } from './create-plan.dto';

// main.ts의 전역 ValidationPipe와 동일한 옵션으로 검증한다
// (whitelist: 정의되지 않은 속성 제거 / transform: 타입 변환)
const validateDto = async <T extends object>(
  cls: new () => T,
  payload: Record<string, unknown>,
) => {
  const instance = plainToInstance(cls, payload);
  const errors = await validate(instance, { whitelist: true });
  return { instance, errors };
};

const validDayPlan = { planDate: '2026-01-01', sortOrder: 0 };

describe('SavePlanDto 검증', () => {
  const base = {
    planName: '도쿄 여행',
    dayPlans: [validDayPlan],
  };

  it('정상 페이로드는 통과한다', async () => {
    const { errors } = await validateDto(SavePlanDto, base);
    expect(errors).toHaveLength(0);
  });

  // ── 경계값 ────────────────────────────────────────────────────────────────
  // tb_plan.plan_name은 VARCHAR(45) — DTO에서 막지 않으면 DB에서 잘리거나 터진다

  it('planName이 45자면 통과한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      planName: 'ㄱ'.repeat(45),
    });
    expect(errors).toHaveLength(0);
  });

  it('planName이 46자면 거부한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      planName: 'ㄱ'.repeat(46),
    });
    expect(errors).not.toHaveLength(0);
  });

  it('planName이 빈 문자열이면 거부한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      planName: '',
    });
    expect(errors).not.toHaveLength(0);
  });

  it('planName이 없으면 거부한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      dayPlans: [validDayPlan],
    });
    expect(errors).not.toHaveLength(0);
  });

  it('dayPlans가 빈 배열이어도 통과한다', async () => {
    // 장소를 담기 전에 일정 껍데기만 저장하는 흐름이 있다
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      dayPlans: [],
    });
    expect(errors).toHaveLength(0);
  });

  it('dayPlans가 배열이 아니면 거부한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      dayPlans: 'not-an-array',
    });
    expect(errors).not.toHaveLength(0);
  });

  // ── 중첩 검증 ─────────────────────────────────────────────────────────────
  // @ValidateNested가 빠지면 자식 항목이 검증 없이 통과한다

  it('dayPlans 항목의 날짜 형식이 잘못되면 거부한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      dayPlans: [{ planDate: '2026/01/01', sortOrder: 0 }],
    });
    expect(errors).not.toHaveLength(0);
  });

  it('dayPlans 항목에 sortOrder가 없으면 거부한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      dayPlans: [{ planDate: '2026-01-01' }],
    });
    expect(errors).not.toHaveLength(0);
  });

  it('dayPlans의 선택 필드는 없어도 통과한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      dayPlans: [validDayPlan],
    });
    expect(errors).toHaveLength(0);
  });

  // ── 도시 조건부 검증 ──────────────────────────────────────────────────────

  it('cityNum만 있어도 통과한다', async () => {
    const { errors } = await validateDto(SavePlanDto, { ...base, cityNum: 1 });
    expect(errors).toHaveLength(0);
  });

  it('cityName·country 직접 입력도 통과한다', async () => {
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      cityName: '도쿄',
      country: '일본',
    });
    expect(errors).toHaveLength(0);
  });

  it('cityName이 50자를 넘으면 거부한다', async () => {
    // tb_city.city_name은 VARCHAR(50)
    const { errors } = await validateDto(SavePlanDto, {
      ...base,
      cityName: 'ㄱ'.repeat(51),
      country: '일본',
    });
    expect(errors).not.toHaveLength(0);
  });

  // ── whitelist ─────────────────────────────────────────────────────────────

  it('정의되지 않은 속성은 제거한다', async () => {
    const { instance } = await validateDto(SavePlanDto, {
      ...base,
      isAdmin: true, // 권한 상승을 노린 추가 필드
    });
    expect(instance).not.toHaveProperty('isAdmin');
  });
});

describe('CreatePlanDto 검증', () => {
  it('planName만 있으면 통과한다', async () => {
    const { errors } = await validateDto(CreatePlanDto, {
      planName: '도쿄 여행',
    });
    expect(errors).toHaveLength(0);
  });

  it('날짜 형식이 잘못되면 거부한다', async () => {
    const { errors } = await validateDto(CreatePlanDto, {
      planName: '도쿄 여행',
      startDate: '2026년 1월 1일',
    });
    expect(errors).not.toHaveLength(0);
  });

  it('cityNum이 문자열이면 거부한다', async () => {
    const { errors } = await validateDto(CreatePlanDto, {
      planName: '도쿄 여행',
      cityNum: 'abc',
    });
    expect(errors).not.toHaveLength(0);
  });
});
