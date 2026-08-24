import {
  Controller,
  Get,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AdminService } from './admin.service';
import { Roles } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import { AdminLogInterceptor } from './interceptors/admin-log.interceptor';
import { Role } from './roles.enum';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

// 관리자 전용 — AuthGuard(인증) → RolesGuard(권한) 순서로 통과해야 한다
@Controller('admin')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.Admin)
@UseInterceptors(AdminLogInterceptor)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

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
}
