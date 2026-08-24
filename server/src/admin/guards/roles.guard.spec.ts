import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../../user/entities/user.entity';
import { Role } from '../roles.enum';
import { RolesGuard } from './roles.guard';

const ADMIN = 1;
const NORMAL = 2;

const mockUserRepo = () => ({
  findOne: jest.fn(),
});

// @Roles 메타데이터와 request.user를 임의로 구성한 ExecutionContext
const makeContext = (user?: { userNum: number }): ExecutionContext => {
  const req: Record<string, unknown> = { user };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => jest.fn(),
    getClass: () => jest.fn(),
  } as unknown as ExecutionContext;
};

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let repo: ReturnType<typeof mockUserRepo>;
  let reflector: Reflector;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        RolesGuard,
        Reflector,
        { provide: getRepositoryToken(User), useFactory: mockUserRepo },
      ],
    }).compile();

    guard = module.get(RolesGuard);
    repo = module.get(getRepositoryToken(User));
    reflector = module.get(Reflector);
  });

  // 정상 경로를 먼저 고정한다
  it('admin 권한 사용자는 통과시킨다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.Admin]);
    repo.findOne.mockResolvedValue({ userNum: ADMIN, role: Role.Admin });

    await expect(
      guard.canActivate(makeContext({ userNum: ADMIN })),
    ).resolves.toBe(true);
  });

  it('일반 사용자가 관리자 엔드포인트에 접근하면 거부한다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.Admin]);
    repo.findOne.mockResolvedValue({ userNum: NORMAL, role: Role.User });

    await expect(
      guard.canActivate(makeContext({ userNum: NORMAL })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('인증되지 않은 요청은 거부한다 — DB를 조회하지 않는다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.Admin]);

    await expect(guard.canActivate(makeContext(undefined))).rejects.toThrow(
      ForbiddenException,
    );
    expect(repo.findOne).not.toHaveBeenCalled();
  });

  // 핵심 — JWT가 아닌 DB를 신뢰한다는 설계를 고정한다.
  // 토큰에 admin이 남아 있어도 DB에서 강등됐으면 즉시 차단돼야 한다
  it('DB에서 권한이 강등된 사용자는 토큰과 무관하게 거부한다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.Admin]);
    repo.findOne.mockResolvedValue({ userNum: ADMIN, role: Role.User });

    await expect(
      guard.canActivate(makeContext({ userNum: ADMIN })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('삭제된 사용자는 거부한다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([Role.Admin]);
    repo.findOne.mockResolvedValue(null);

    await expect(
      guard.canActivate(makeContext({ userNum: ADMIN })),
    ).rejects.toThrow(ForbiddenException);
  });

  it('@Roles가 없는 엔드포인트는 DB 조회 없이 통과시킨다', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

    await expect(
      guard.canActivate(makeContext({ userNum: NORMAL })),
    ).resolves.toBe(true);
    expect(repo.findOne).not.toHaveBeenCalled();
  });
});
