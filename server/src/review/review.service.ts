import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Review } from './entities/review.entity';
import { ReviewLike } from './entities/review-like.entity';
import { CreateReviewDto } from './dto/create-review.dto';
import { Report } from '../community/entities/report.entity';

@Injectable()
export class ReviewService {
  constructor(
    @InjectRepository(Review) private readonly reviewRepo: Repository<Review>,
    @InjectRepository(ReviewLike)
    private readonly likeRepo: Repository<ReviewLike>,
    @InjectRepository(Report)
    private readonly reportRepo: Repository<Report>,
  ) {}

  private readonly logger = new Logger(ReviewService.name);

  // placeId 기준 평균 평점·리뷰 수 집계
  async getStats(
    placeId: string,
  ): Promise<{ avgRating: number; count: number }> {
    const result = await this.reviewRepo
      .createQueryBuilder('r')
      .select('AVG(r.rating)', 'avg')
      .addSelect('COUNT(*)', 'cnt')
      .where('r.place_id = :placeId', { placeId })
      .getRawOne<{ avg: string | null; cnt: string }>();

    const count = Number(result?.cnt ?? 0);
    const avgRating =
      count > 0 ? Math.round(Number(result?.avg ?? 0) * 10) / 10 : 0;
    return { avgRating, count };
  }

  // 여러 placeId를 한 번에 집계 — 검색 카드 일괄 렌더용
  async getBulkStats(
    placeIds: string[],
  ): Promise<Record<string, { avgRating: number; count: number }>> {
    if (placeIds.length === 0) return {};

    const rows = await this.reviewRepo
      .createQueryBuilder('r')
      .select('r.place_id', 'placeId')
      .addSelect('AVG(r.rating)', 'avg')
      .addSelect('COUNT(*)', 'cnt')
      .where('r.place_id IN (:...placeIds)', { placeIds })
      .groupBy('r.place_id')
      .getRawMany<{ placeId: string; avg: string; cnt: string }>();

    return Object.fromEntries(
      rows.map((r) => {
        const count = Number(r.cnt);
        const avgRating = Math.round(Number(r.avg) * 10) / 10;
        return [r.placeId, { avgRating, count }];
      }),
    );
  }

  // placeId 기준 리뷰 목록 조회 — 좋아요 수·로그인 유저 좋아요 여부 포함
  async findByPlace(
    placeId: string,
    userNum?: number,
  ): Promise<(Review & { likeCount: number; isLiked: boolean })[]> {
    const reviews = await this.reviewRepo.find({
      where: { placeId },
      relations: ['user'],
      order: { createdAt: 'DESC' },
    });

    return Promise.all(
      reviews.map(async (r) => {
        const likeCount = await this.likeRepo.count({
          where: { review: { reviewNum: r.reviewNum } },
        });
        const isLiked = userNum
          ? !!(await this.likeRepo.findOne({
              where: { review: { reviewNum: r.reviewNum }, user: { userNum } },
            }))
          : false;
        return Object.assign(r, { likeCount, isLiked });
      }),
    );
  }

  findAll(): Promise<Review[]> {
    return this.reviewRepo.find({
      relations: ['user', 'city'],
      order: { createdAt: 'DESC' },
    });
  }

  async create(userNum: number, dto: CreateReviewDto): Promise<Review> {
    const review = this.reviewRepo.create({
      user: { userNum },
      ...(dto.cityNum && { city: { cityNum: dto.cityNum } }),
      placeId: dto.placeId ?? null,
      locationName: dto.locationName ?? null,
      rating: dto.rating,
      content: dto.content ?? null,
    });
    return this.reviewRepo.save(review);
  }

  async remove(reviewNum: number, userNum: number): Promise<void> {
    const review = await this.reviewRepo.findOne({
      where: { reviewNum },
      relations: ['user'],
    });
    if (!review) throw new NotFoundException('리뷰를 찾을 수 없습니다');
    if (review.user.userNum !== userNum)
      throw new ForbiddenException('삭제 권한이 없습니다');
    // 소프트 삭제 — 신고 처리·오판 복구를 위해 행을 남긴다
    await this.reviewRepo.softRemove(review);
  }

  // 리뷰 신고 — community의 reportPost와 동일한 중복 차단 패턴
  async reportReview(
    reviewNum: number,
    userNum: number,
    reason: string | null,
  ): Promise<void> {
    const review = await this.reviewRepo.findOne({ where: { reviewNum } });
    if (!review) throw new NotFoundException('리뷰를 찾을 수 없습니다');

    // MySQL은 NULL을 유니크 중복으로 보지 않아 DB 제약만으로는 못 막는다 — 사전 검사 필수
    const exists = await this.reportRepo.findOne({
      where: {
        reporter: { userNum },
        community: IsNull(),
        comment: IsNull(),
        review: { reviewNum },
      },
    });
    if (exists) throw new ConflictException('이미 신고한 리뷰입니다');

    await this.reportRepo.save(
      this.reportRepo.create({
        reporter: { userNum },
        community: null,
        comment: null,
        review: { reviewNum },
        reason,
      }),
    );
    this.logger.warn(`리뷰 신고 — review:${reviewNum} reporter:${userNum}`);
  }

  async toggleLike(
    reviewNum: number,
    userNum: number,
  ): Promise<{ liked: boolean; likeCount: number }> {
    const existing = await this.likeRepo.findOne({
      where: { review: { reviewNum }, user: { userNum } },
    });

    if (existing) {
      await this.likeRepo.remove(existing);
    } else {
      await this.likeRepo.save(
        this.likeRepo.create({ review: { reviewNum }, user: { userNum } }),
      );
    }

    const likeCount = await this.likeRepo.count({
      where: { review: { reviewNum } },
    });
    return { liked: !existing, likeCount };
  }
}
