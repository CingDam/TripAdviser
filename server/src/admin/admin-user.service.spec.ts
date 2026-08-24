import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../user/entities/user.entity';
import { AdminUserService } from './admin-user.service';
import { Role } from './roles.enum';

const ADMIN = 1;
const TARGET = 2;

const mockUserRepo = () => ({
  findOne: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn(),
});

describe('AdminUserService', () => {
  let service: AdminUserService;
  let repo: ReturnType<typeof mockUserRepo>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AdminUserService,
        { provide: getRepositoryToken(User), useFactory: mockUserRepo },
      ],
    }).compile();

    service = module.get(AdminUserService);
    repo = module.get(getRepositoryToken(User));
  });

  describe('suspend', () => {
    const normalUser = { userNum: TARGET, role: Role.User };

    // 정상 경로를 먼저 고정한다
    it('일반 회원을 지정 일수만큼 정지한다', async () => {
      repo.findOne.mockResolvedValue(normalUser);

      await service.suspend(TARGET, ADMIN, { days: 7 });

      const [where, patch] = repo.update.mock.calls[0] as [
        { userNum: number },
        { suspendedUntil: Date | null },
      ];
      expect(where.userNum).toBe(TARGET);
      expect(patch.suspendedUntil).toBeInstanceOf(Date);
      // 7일 뒤 근처인지 확인 (실행 시간 오차 허용)
      const diffDays =
        (patch.suspendedUntil!.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
      expect(diffDays).toBeGreaterThan(6.9);
      expect(diffDays).toBeLessThan(7.1);
    });

    it('days=0이면 정지를 해제한다', async () => {
      repo.findOne.mockResolvedValue(normalUser);

      await service.suspend(TARGET, ADMIN, { days: 0 });

      const [, patch] = repo.update.mock.calls[0] as [
        unknown,
        { suspendedUntil: Date | null },
      ];
      expect(patch.suspendedUntil).toBeNull();
    });

    // 핵심 — 스스로를 정지시키면 복구 수단이 없어진다
    it('본인 계정은 정지할 수 없다', async () => {
      await expect(
        service.suspend(ADMIN, ADMIN, { days: 7 }),
      ).rejects.toThrow(BadRequestException);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('다른 관리자 계정도 정지할 수 없다', async () => {
      repo.findOne.mockResolvedValue({ userNum: TARGET, role: Role.Admin });

      await expect(
        service.suspend(TARGET, ADMIN, { days: 7 }),
      ).rejects.toThrow(BadRequestException);
      expect(repo.update).not.toHaveBeenCalled();
    });

    it('없는 사용자는 거부한다', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(
        service.suspend(TARGET, ADMIN, { days: 7 }),
      ).rejects.toThrow(NotFoundException);
      expect(repo.update).not.toHaveBeenCalled();
    });
  });
});
