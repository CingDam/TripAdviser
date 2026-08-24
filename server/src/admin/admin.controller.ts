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
import { AdminService } from './admin.service';
import { HandleReportDto } from './dto/handle-report.dto';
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
@Controller('admin')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.Admin)
@UseInterceptors(AdminLogInterceptor)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly reportService: AdminReportService,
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
}
