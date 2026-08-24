import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../user/entities/user.entity';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminLog } from './entities/admin-log.entity';
import { RolesGuard } from './guards/roles.guard';
import { AdminLogInterceptor } from './interceptors/admin-log.interceptor';

@Module({
  // User — RolesGuard의 role 조회용 / AdminLog — 감사 로그 기록용
  imports: [TypeOrmModule.forFeature([AdminLog, User])],
  controllers: [AdminController],
  providers: [AdminService, RolesGuard, AdminLogInterceptor],
  // 다른 모듈(신고 처리 등)에서 관리자 전용 엔드포인트를 만들 때 재사용한다
  exports: [RolesGuard, AdminLogInterceptor, TypeOrmModule],
})
export class AdminModule {}
