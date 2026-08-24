import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Comment } from '../community/entities/comment.entity';
import { Community } from '../community/entities/community.entity';
import { Report } from '../community/entities/report.entity';
import { Review } from '../review/entities/review.entity';
import { User } from '../user/entities/user.entity';
import { HandleReportDto } from './dto/handle-report.dto';

// 신고 대상 종류 — 목록 응답에서 프론트가 분기하는 값
export type ReportTargetType = 'community' | 'comment' | 'review';

export interface ReportListItem {
  reportNum: number;
  targetType: ReportTargetType;
  targetNum: number;
  // 삭제된 대상은 null — 이미 처리됐거나 작성자가 지운 경우
  targetContent: string | null;
  targetDeleted: boolean;
  reporterName: string;
  reason: string | null;
  createdAt: Date;
}

@Injectable()
export class AdminReportService {
  constructor(
    @InjectRepository(Report)
    private readonly reportRepo: Repository<Report>,
  ) {}

  // 미처리 신고 목록 — 오래된 순. 먼저 들어온 신고를 먼저 처리하기 위해서다
  async findPending(
    page: number,
    limit: number,
  ): Promise<{ data: ReportListItem[]; total: number }> {
    const [reports, total] = await this.reportRepo.findAndCount({
      where: { isHandled: false },
      // 대상이 소프트 삭제됐어도 신고는 목록에 보여야 하므로 withDeleted
      withDeleted: true,
      relations: ['reporter', 'community', 'comment', 'review'],
      order: { createdAt: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data: reports.map((r) => this.toListItem(r)), total };
  }

  private toListItem(report: Report): ReportListItem {
    const { targetType, targetNum, content, deleted } =
      this.resolveTarget(report);
    return {
      reportNum: report.reportNum,
      targetType,
      targetNum,
      targetContent: content,
      targetDeleted: deleted,
      reporterName: report.reporter?.name ?? '(탈퇴한 사용자)',
      reason: report.reason,
      createdAt: report.createdAt,
    };
  }

  // 컬럼 분리 방식이라 셋 중 채워진 하나를 찾아 종류를 판별한다
  private resolveTarget(report: Report): {
    targetType: ReportTargetType;
    targetNum: number;
    content: string | null;
    deleted: boolean;
  } {
    if (report.community) {
      return {
        targetType: 'community',
        targetNum: report.community.communityNum,
        content: report.community.title,
        deleted: report.community.deletedAt !== null,
      };
    }
    if (report.comment) {
      return {
        targetType: 'comment',
        targetNum: report.comment.commentNum,
        content: report.comment.content,
        deleted: report.comment.deletedAt !== null,
      };
    }
    if (report.review) {
      return {
        targetType: 'review',
        targetNum: report.review.reviewNum,
        content: report.review.content,
        deleted: report.review.deletedAt !== null,
      };
    }
    // 대상 FK가 CASCADE로 모두 끊긴 경우 — 원본이 하드 삭제된 신고
    return {
      targetType: 'community',
      targetNum: 0,
      content: null,
      deleted: true,
    };
  }

  // 신고 처리 — 대상 삭제와 신고 종결이 함께 성공하거나 함께 실패해야 한다
  async handle(
    reportNum: number,
    adminNum: number,
    dto: HandleReportDto,
  ): Promise<void> {
    await this.reportRepo.manager.transaction(async (em) => {
      // 쓰기 잠금 — 일반 SELECT는 락을 걸지 않아, 두 관리자가 동시에 같은 신고를
      // 처리하면 둘 다 isHandled=false를 읽어 대상이 두 번 삭제될 수 있다
      const report = await em.findOne(Report, {
        where: { reportNum },
        withDeleted: true,
        relations: ['community', 'comment', 'review'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!report) throw new NotFoundException('신고를 찾을 수 없습니다');
      if (report.isHandled) {
        throw new NotFoundException('이미 처리된 신고입니다');
      }

      if (dto.action === 'delete') {
        await this.softDeleteTarget(em, report);
      }

      report.isHandled = true;
      // FK만 채우면 되므로 부분 엔티티로 참조한다 (User 전체 조회 불필요)
      report.handledBy = { userNum: adminNum } as User;
      report.handledAt = new Date();
      await em.save(Report, report);
    });
  }

  // 대상 종류별 소프트 삭제 — 이미 삭제됐으면 건너뛴다(멱등)
  private async softDeleteTarget(
    em: EntityManager,
    report: Report,
  ): Promise<void> {
    if (report.community && report.community.deletedAt === null) {
      await em.softRemove(Community, report.community);
      return;
    }
    if (report.comment && report.comment.deletedAt === null) {
      await em.softRemove(Comment, report.comment);
      return;
    }
    if (report.review && report.review.deletedAt === null) {
      await em.softRemove(Review, report.review);
    }
  }
}
