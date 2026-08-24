import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { firstValueFrom, of, throwError } from 'rxjs';
import { AdminLog } from '../entities/admin-log.entity';
import { AdminLogInterceptor } from './admin-log.interceptor';

const ADMIN = 1;

const mockLogRepo = () => ({
  create: jest.fn((data: unknown) => data),
  save: jest.fn().mockResolvedValue({}),
});

const makeContext = (req: Record<string, unknown>): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => req }),
  }) as unknown as ExecutionContext;

const nextOk: CallHandler = { handle: () => of({ ok: true }) };

describe('AdminLogInterceptor', () => {
  let interceptor: AdminLogInterceptor;
  let repo: ReturnType<typeof mockLogRepo>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AdminLogInterceptor,
        { provide: getRepositoryToken(AdminLog), useFactory: mockLogRepo },
      ],
    }).compile();

    interceptor = module.get(AdminLogInterceptor);
    repo = module.get(getRepositoryToken(AdminLog));
  });

  const deleteReq = {
    method: 'DELETE',
    route: { path: '/api/admin/community/:id' },
    originalUrl: '/api/admin/community/12',
    params: { id: '12', type: 'community' },
    body: { reason: '스팸' },
    user: { userNum: ADMIN },
  };

  // 정상 경로 — 감사 로그의 존재 이유 자체
  it('삭제 요청 성공 시 관리자·대상·사유를 기록한다', async () => {
    await firstValueFrom(
      interceptor.intercept(makeContext({ ...deleteReq }), nextOk),
    );

    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DELETE /api/admin/community/:id',
        targetType: 'community',
        targetNum: 12,
        reason: '스팸',
      }),
    );
  });

  it('조회(GET) 요청은 기록하지 않는다', async () => {
    await firstValueFrom(
      interceptor.intercept(
        makeContext({ ...deleteReq, method: 'GET' }),
        nextOk,
      ),
    );

    expect(repo.save).not.toHaveBeenCalled();
  });

  it('요청이 실패하면 기록하지 않는다 — 시도와 실행을 구분한다', async () => {
    const nextFail: CallHandler = {
      handle: () => throwError(() => new Error('삭제 실패')),
    };

    await expect(
      firstValueFrom(
        interceptor.intercept(makeContext({ ...deleteReq }), nextFail),
      ),
    ).rejects.toThrow('삭제 실패');
    expect(repo.save).not.toHaveBeenCalled();
  });

  // 핵심 — 로그 실패가 관리자 작업 자체를 되돌리면 안 된다
  it('로그 기록이 실패해도 요청 응답은 정상 반환한다', async () => {
    repo.save.mockRejectedValue(new Error('DB 다운'));

    await expect(
      firstValueFrom(
        interceptor.intercept(makeContext({ ...deleteReq }), nextOk),
      ),
    ).resolves.toEqual({ ok: true });
  });

  it('사유가 없으면 null로 기록한다', async () => {
    await firstValueFrom(
      interceptor.intercept(makeContext({ ...deleteReq, body: {} }), nextOk),
    );

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ reason: null }),
    );
  });
});
