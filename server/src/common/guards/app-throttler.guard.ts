import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Request } from 'express';
import { isInternalRequest } from './internal-secret';

// 전역 Rate Limit — ai-server의 내부 호출(검증된 X-Internal-Secret)은 제외한다.
// ai-server는 서버 한 대라 IP가 하나다. 그대로 두면 모든 사용자의 챗봇 tool 호출(장소 검색 등)과
// 턴 기록이 그 IP 하나의 60회/분을 나눠 써 429가 난다. 사용자 단위 제한은 /ai/* 진입점에서 이미 건다
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async shouldSkip(
    context: ExecutionContext,
  ): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    if (isInternalRequest(req, process.env.INTERNAL_SECRET)) return true;
    return super.shouldSkip(context);
  }
}
