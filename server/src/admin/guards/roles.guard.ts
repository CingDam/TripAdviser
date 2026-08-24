import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { Role } from '../roles.enum';

interface RequestWithUser {
  user?: { userNum: number };
  dbRole?: Role;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    // @Roles가 없는 엔드포인트는 이 Guard의 관심사가 아니다 — DB를 조회하지 않는다
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const userNum = req.user?.userNum;
    // AuthGuard('jwt')가 먼저 돌아야 user가 채워진다. 없으면 인증 자체가 안 된 것
    if (userNum === undefined) throw new ForbiddenException('권한이 없습니다');

    // JWT가 아닌 DB에서 role을 읽는다 — 토큰은 회수할 수 없어 권한 강등이
    // 만료(7d)까지 반영되지 않기 때문. @Roles 엔드포인트에서만 조회하므로 비용은 무시할 수준
    const user = await this.userRepo.findOne({
      where: { userNum },
      select: { userNum: true, role: true },
    });
    if (!user || !required.includes(user.role)) {
      throw new ForbiddenException('권한이 없습니다');
    }

    // 감사 로그 인터셉터가 재조회 없이 쓰도록 요청에 부착
    req.dbRole = user.role;
    return true;
  }
}
