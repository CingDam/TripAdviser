import { SetMetadata } from '@nestjs/common';
import { Role } from '../roles.enum';

export const ROLES_KEY = 'roles';

// 핸들러·컨트롤러에 필요 권한을 표시 — RolesGuard가 이 메타데이터를 읽는다
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
