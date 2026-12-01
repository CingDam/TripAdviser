import { ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AdminReportService } from './admin-report.service';
import { AdminStatsService } from './admin-stats.service';
import { AdminUserService } from './admin-user.service';
import { AdminService } from './admin.service';
import { HandleReportDto } from './dto/handle-report.dto';
import { SuspendUserDto } from './dto/suspend-user.dto';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import { AdminLogInterceptor } from './interceptors/admin-log.interceptor';
import { Role } from './roles.enum';

interface AuthRequest {
  user: { userNum: number };
}

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

// 관리자 전용 — AuthGuard(인증) → RolesGuard(권한) 순서로 통과해야 한다
@ApiTags('관리자')
@Controller('admin')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.Admin)
@UseInterceptors(AdminLogInterceptor)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly reportService: AdminReportService,
    private readonly statsService: AdminStatsService,
    private readonly userService: AdminUserService,
  ) {}

  // GET /api/admin/me — 관리자 권한 확인용. 프론트 라우트 가드가 호출한다
  @Get('me')
  me() {
    return { isAdmin: true };
  }

  // GET /api/admin/logs — 감사 로그 목록 (?page=1&limit=20)
  @Get('logs')
  findLogs(@Query('page') pageStr?: string, @Query('limit') limitStr?: string) {
    const page = pageStr !== undefined ? Math.max(1, Number(pageStr)) : 1;
    const limit =
      limitStr !== undefined
        ? Math.min(MAX_LIMIT, Math.max(1, Number(limitStr)))
        : DEFAULT_LIMIT;
    return this.adminService.findLogs(page, limit);
  }

  // GET /api/admin/reports — 미처리 신고 목록 (?page=1&limit=20)
  @Get('reports')
  findPendingReports(
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = pageStr !== undefined ? Math.max(1, Number(pageStr)) : 1;
    const limit =
      limitStr !== undefined
        ? Math.min(MAX_LIMIT, Math.max(1, Number(limitStr)))
        : DEFAULT_LIMIT;
    return this.reportService.findPending(page, limit);
  }

  // PATCH /api/admin/reports/:id — 신고 처리 (delete=대상 삭제 / dismiss=반려)
  // AdminLogInterceptor가 이 호출을 tb_admin_log에 자동 기록한다
  @Patch('reports/:id')
  handleReport(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthRequest,
    @Body() dto: HandleReportDto,
  ) {
    return this.reportService.handle(id, req.user.userNum, dto);
  }

  // GET /api/admin/stats — 대시보드 지표 (회원·일정·게시글 수, 가입 추이, 인기 도시)
  @Get('stats')
  getStats() {
    return this.statsService.getStats();
  }

  // GET /api/admin/users — 회원 목록 (?page=1&limit=20&keyword=검색어)
  @Get('users')
  findUsers(
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
    @Query('keyword') keyword?: string,
  ) {
    const page = pageStr !== undefined ? Math.max(1, Number(pageStr)) : 1;
    const limit =
      limitStr !== undefined
        ? Math.min(MAX_LIMIT, Math.max(1, Number(limitStr)))
        : DEFAULT_LIMIT;
    return this.userService.findAll(page, limit, keyword);
  }

  // PATCH /api/admin/users/:id/suspend — 회원 정지 (days=0이면 해제)
  // AdminLogInterceptor가 이 호출을 tb_admin_log에 자동 기록한다
  @Patch('users/:id/suspend')
  suspendUser(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthRequest,
    @Body() dto: SuspendUserDto,
  ) {
    return this.userService.suspend(id, req.user.userNum, dto);
  }
}
