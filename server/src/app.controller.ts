import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // GET /api/health — 배포 헬스체크(Railway healthcheckPath)용 생존 확인
  // 프로세스가 요청을 받으면 무조건 200: DB·Redis가 잠깐 느리거나 끊겨도
  // 배포가 실패하거나 재시작 루프에 빠지지 않게 의존성은 여기서 보지 않는다
  // 요청 한도에서 빼야 모니터가 429로 '장애'를 오판하지 않는다
  @SkipThrottle()
  @Get('health')
  live() {
    return { status: 'ok' as const };
  }

  // GET /api/health/ready — MySQL·Redis까지 확인(외부 모니터링용), 하나라도 안 되면 503
  @SkipThrottle()
  @Get('health/ready')
  async ready(@Res({ passthrough: true }) res: Response) {
    const result = await this.appService.health();
    if (result.status !== 'ok') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
