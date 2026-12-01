import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { DomainRuleError } from './domain-rule.error';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    // 도메인 규칙 위반은 클라이언트 입력 문제 — 400으로 응답하고 메시지를 그대로 전달
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : exception instanceof DomainRuleError
          ? HttpStatus.BAD_REQUEST
          : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException || exception instanceof DomainRuleError
        ? exception.message
        : '알 수 없는 서버 오류';

    if (status >= 500) {
      // 5xx — 스택 트레이스까지 출력해 원인 파악
      this.logger.error(
        `${req.method} ${req.originalUrl} ${status} — ${message}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else if (status >= 400) {
      // 4xx — 한 줄 warn (스팸 방지)
      this.logger.warn(
        `${req.method} ${req.originalUrl} ${status} — ${message}`,
      );
    }

    res.status(status).json({
      statusCode: status,
      message,
      path: req.originalUrl,
    });
  }
}
