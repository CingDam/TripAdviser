import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Report } from '../community/entities/report.entity';
import { ReviewLike } from './entities/review-like.entity';
import { Review } from './entities/review.entity';
import { ReviewService } from './review.service';

const OWNER = 1;
const OTHER = 2;
const REVIEW = 7;

const mockRepo = () => ({
  findOne: jest.fn(),
  create: jest.fn((data: unknown) => data),
  save: jest.fn((data: unknown) => data),
  remove: jest.fn(),
  softRemove: jest.fn(),
  count: jest.fn(),
});

describe('ReviewService', () => {
  let service: ReviewService;
  let reviewRepo: ReturnType<typeof mockRepo>;
  let reportRepo: ReturnType<typeof mockRepo>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        ReviewService,
        { provide: getRepositoryToken(Review), useFactory: mockRepo },
        { provide: getRepositoryToken(ReviewLike), useFactory: mockRepo },
        { provide: getRepositoryToken(Report), useFactory: mockRepo },
      ],
    }).compile();

    service = module.get(ReviewService);
    reviewRepo = module.get(getRepositoryToken(Review));
    reportRepo = module.get(getRepositoryToken(Report));
  });

  describe('remove', () => {
    it('본인 리뷰는 소프트 삭제한다 — 물리 삭제하지 않는다', async () => {
      reviewRepo.findOne.mockResolvedValue({
        reviewNum: REVIEW,
        user: { userNum: OWNER },
      });

      await service.remove(REVIEW, OWNER);

      expect(reviewRepo.softRemove).toHaveBeenCalled();
      expect(reviewRepo.remove).not.toHaveBeenCalled();
    });

    it('남의 리뷰는 삭제할 수 없다', async () => {
      reviewRepo.findOne.mockResolvedValue({
        reviewNum: REVIEW,
        user: { userNum: OWNER },
      });

      await expect(service.remove(REVIEW, OTHER)).rejects.toThrow(
        '삭제 권한이 없습니다',
      );
      expect(reviewRepo.softRemove).not.toHaveBeenCalled();
    });
  });

  describe('reportReview', () => {
    it('신고를 저장한다', async () => {
      reviewRepo.findOne.mockResolvedValue({ reviewNum: REVIEW });
      reportRepo.findOne.mockResolvedValue(null);

      await service.reportReview(REVIEW, OTHER, '부적절함');

      expect(reportRepo.save).toHaveBeenCalled();
      const created = reportRepo.create.mock.calls[0][0] as {
        review: { reviewNum: number };
        community: null;
        comment: null;
        reason: string;
      };
      expect(created.review.reviewNum).toBe(REVIEW);
      expect(created.community).toBeNull();
      expect(created.comment).toBeNull();
      expect(created.reason).toBe('부적절함');
    });

    // MySQL 유니크 제약이 NULL을 중복으로 보지 않아 사전 검사가 유일한 방어선이다
    it('같은 리뷰를 두 번 신고하면 거부한다', async () => {
      reviewRepo.findOne.mockResolvedValue({ reviewNum: REVIEW });
      reportRepo.findOne.mockResolvedValue({ reportNum: 1 });

      await expect(service.reportReview(REVIEW, OTHER, '사유')).rejects.toThrow(
        ConflictException,
      );
      expect(reportRepo.save).not.toHaveBeenCalled();
    });

    it('없는 리뷰는 신고할 수 없다', async () => {
      reviewRepo.findOne.mockResolvedValue(null);

      await expect(service.reportReview(REVIEW, OTHER, null)).rejects.toThrow(
        NotFoundException,
      );
      expect(reportRepo.save).not.toHaveBeenCalled();
    });
  });
});
