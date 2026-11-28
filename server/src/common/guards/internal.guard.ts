import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { isInternalRequest } from './internal-secret';

// ai-server 전용 내부 엔드포인트 보호. INTERNAL_SECRET 미설정(로컬 개발)이면 통과시킨다 —
// 운영에서는 ai-proxy 서비스가 INTERNAL_SECRET 없이 시작을 거부하므로 항상 검증된다
@Injectable()
export class InternalGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.config.get<string>('INTERNAL_SECRET');
    if (!secret) return true;
    const req = context.switchToHttp().getRequest<Request>();
    if (isInternalRequest(req, secret)) return true;
    throw new ForbiddenException('접근이 거부되었습니다');
  }
}
