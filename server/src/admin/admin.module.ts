import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Comment } from '../community/entities/comment.entity';
import { Community } from '../community/entities/community.entity';
import { Report } from '../community/entities/report.entity';
import { Review } from '../review/entities/review.entity';
import { Plan } from '../plan/entities/plan.entity';
import { User } from '../user/entities/user.entity';
import { AdminReportService } from './admin-report.service';
import { AdminStatsService } from './admin-stats.service';
import { AdminUserService } from './admin-user.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminLog } from './entities/admin-log.entity';
import { RolesGuard } from './guards/roles.guard';
import { AdminLogInterceptor } from './interceptors/admin-log.interceptor';

@Module({
  // User — RolesGuard의 role 조회용 / AdminLog — 감사 로그 기록용
  // Report·대상 엔티티 — 신고 처리(소프트 삭제)용. 같은 Repository 토큰을 공유한다
  imports: [
    TypeOrmModule.forFeature([
      AdminLog,
      User,
      Report,
      Community,
      Comment,
      Review,
      Plan,
    ]),
  ],
  controllers: [AdminController],
  providers: [
    AdminService,
    AdminReportService,
    AdminStatsService,
    AdminUserService,
    RolesGuard,
    AdminLogInterceptor,
  ],
  // 다른 모듈(신고 처리 등)에서 관리자 전용 엔드포인트를 만들 때 재사용한다
  exports: [RolesGuard, AdminLogInterceptor, TypeOrmModule],
})
export class AdminModule {}
