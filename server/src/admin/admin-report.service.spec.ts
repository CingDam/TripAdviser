import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Comment } from '../community/entities/comment.entity';
import { Community } from '../community/entities/community.entity';
import { Report } from '../community/entities/report.entity';
import { Review } from '../review/entities/review.entity';
import { AdminReportService } from './admin-report.service';

const ADMIN = 1;
const REPORT = 10;

// 트랜잭션 콜백을 즉시 실행해 실제 트랜잭션 없이 내부 로직만 검증한다
// save 호출 인자를 꺼내 검증하므로 반환 타입을 명시한다 (any 접근 방지)
interface SavedReport {
  isHandled: boolean;
  handledBy: { userNum: number };
}

const em = {
  findOne: jest.fn(),
  save: jest.fn<Promise<unknown>, [unknown, SavedReport]>(),
  softRemove: jest.fn(),
};

const mockReportRepo = () => ({
  findAndCount: jest.fn(),
  manager: {
    transaction: jest.fn((cb: (m: unknown) => unknown) => cb(em)),
  },
});

describe('AdminReportService', () => {
  let service: AdminReportService;
  let reportRepo: ReturnType<typeof mockReportRepo>;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AdminReportService,
        { provide: getRepositoryToken(Report), useFactory: mockReportRepo },
      ],
    }).compile();

    service = module.get(AdminReportService);
    reportRepo = module.get(getRepositoryToken(Report));
  });

  describe('findPending', () => {
    it('게시글 신고를 목록 항목으로 변환한다', async () => {
      reportRepo.findAndCount.mockResolvedValue([
        [
          {
            reportNum: REPORT,
            reporter: { name: '신고자' },
            community: { communityNum: 5, title: '제목', deletedAt: null },
            comment: null,
            review: null,
            reason: '스팸',
            createdAt: new Date('2026-08-24'),
          },
        ],
        1,
      ]);

      const result = await service.findPending(1, 20);

      expect(result.total).toBe(1);
      expect(result.data[0]).toMatchObject({
        targetType: 'community',
        targetNum: 5,
        targetContent: '제목',
        targetDeleted: false,
        reporterName: '신고자',
      });
    });

    it('리뷰 신고를 review 타입으로 판별한다', async () => {
      reportRepo.findAndCount.mockResolvedValue([
        [
          {
            reportNum: REPORT,
            reporter: { name: '신고자' },
            community: null,
            comment: null,
            review: { reviewNum: 7, content: '리뷰내용', deletedAt: null },
            reason: null,
            createdAt: new Date(),
          },
        ],
        1,
      ]);

      const result = await service.findPending(1, 20);

      expect(result.data[0]).toMatchObject({
        targetType: 'review',
        targetNum: 7,
      });
    });

    // 대상이 이미 지워진 신고도 목록에 남아야 관리자가 종결 처리할 수 있다
    it('삭제된 대상은 targetDeleted=true로 표시한다', async () => {
      reportRepo.findAndCount.mockResolvedValue([
        [
          {
            reportNum: REPORT,
            reporter: { name: '신고자' },
            community: null,
            comment: { commentNum: 3, content: '댓글', deletedAt: new Date() },
            review: null,
            reason: null,
            createdAt: new Date(),
          },
        ],
        1,
      ]);

      const result = await service.findPending(1, 20);

      expect(result.data[0].targetDeleted).toBe(true);
    });

    it('탈퇴한 신고자는 안내 문구로 대체한다', async () => {
      reportRepo.findAndCount.mockResolvedValue([
        [
          {
            reportNum: REPORT,
            reporter: null,
            community: { communityNum: 5, title: '제목', deletedAt: null },
            comment: null,
            review: null,
            reason: null,
            createdAt: new Date(),
          },
        ],
        1,
      ]);

      const result = await service.findPending(1, 20);

      expect(result.data[0].reporterName).toBe('(탈퇴한 사용자)');
    });
  });

  describe('handle', () => {
    const pendingPostReport = {
      reportNum: REPORT,
      isHandled: false,
      community: { communityNum: 5, deletedAt: null },
      comment: null,
      review: null,
    };

    // 정상 경로 — 대상 삭제 + 신고 종결이 함께 일어난다
    it('delete 액션은 대상을 소프트 삭제하고 신고를 종결한다', async () => {
      em.findOne.mockResolvedValue({ ...pendingPostReport });

      await service.handle(REPORT, ADMIN, { action: 'delete' });

      expect(em.softRemove).toHaveBeenCalledWith(
        Community,
        expect.objectContaining({ communityNum: 5 }),
      );
      const saved = em.save.mock.calls[0][1];
      expect(saved.isHandled).toBe(true);
      expect(saved.handledBy.userNum).toBe(ADMIN);
    });

    // 핵심 — 반려는 신고만 종결하고 콘텐츠를 건드리지 않아야 한다
    it('dismiss 액션은 대상을 삭제하지 않는다', async () => {
      em.findOne.mockResolvedValue({ ...pendingPostReport });

      await service.handle(REPORT, ADMIN, { action: 'dismiss' });

      expect(em.softRemove).not.toHaveBeenCalled();
      const saved = em.save.mock.calls[0][1];
      expect(saved.isHandled).toBe(true);
    });

    it('리뷰 신고는 Review를 삭제한다', async () => {
      em.findOne.mockResolvedValue({
        reportNum: REPORT,
        isHandled: false,
        community: null,
        comment: null,
        review: { reviewNum: 7, deletedAt: null },
      });

      await service.handle(REPORT, ADMIN, { action: 'delete' });

      expect(em.softRemove).toHaveBeenCalledWith(
        Review,
        expect.objectContaining({ reviewNum: 7 }),
      );
    });

    it('댓글 신고는 Comment를 삭제한다', async () => {
      em.findOne.mockResolvedValue({
        reportNum: REPORT,
        isHandled: false,
        community: null,
        comment: { commentNum: 3, deletedAt: null },
        review: null,
      });

      await service.handle(REPORT, ADMIN, { action: 'delete' });

      expect(em.softRemove).toHaveBeenCalledWith(
        Comment,
        expect.objectContaining({ commentNum: 3 }),
      );
    });

    // 이미 삭제된 대상을 다시 지우려 하면 안 된다 (멱등)
    it('이미 삭제된 대상은 다시 삭제하지 않는다', async () => {
      em.findOne.mockResolvedValue({
        reportNum: REPORT,
        isHandled: false,
        community: { communityNum: 5, deletedAt: new Date() },
        comment: null,
        review: null,
      });

      await service.handle(REPORT, ADMIN, { action: 'delete' });

      expect(em.softRemove).not.toHaveBeenCalled();
      expect(em.save).toHaveBeenCalled();
    });

    it('없는 신고는 거부한다 — 아무것도 삭제하지 않는다', async () => {
      em.findOne.mockResolvedValue(null);

      await expect(
        service.handle(REPORT, ADMIN, { action: 'delete' }),
      ).rejects.toThrow(NotFoundException);
      expect(em.softRemove).not.toHaveBeenCalled();
      expect(em.save).not.toHaveBeenCalled();
    });

    // 중복 처리 방지 — 두 관리자가 동시에 같은 신고를 처리하는 경우
    it('이미 처리된 신고는 거부한다 — 대상을 다시 삭제하지 않는다', async () => {
      em.findOne.mockResolvedValue({ ...pendingPostReport, isHandled: true });

      await expect(
        service.handle(REPORT, ADMIN, { action: 'delete' }),
      ).rejects.toThrow(NotFoundException);
      expect(em.softRemove).not.toHaveBeenCalled();
    });
  });
});
