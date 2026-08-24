import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Observable, tap } from 'rxjs';
import { Repository } from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { AdminLog } from '../entities/admin-log.entity';

// 상태를 바꾸는 메서드만 감사 대상 — 단순 조회까지 남기면 로그가 의미를 잃는다
const MUTATING_METHODS = ['POST', 'PATCH', 'PUT', 'DELETE'];

interface AdminRequest {
  method: string;
  route?: { path?: string };
  originalUrl: string;
  params: Record<string, string>;
  body?: Record<string, unknown>;
  user?: { userNum: number };
}

@Injectable()
export class AdminLogInterceptor implements NestInterceptor {
  private readonly logger = new Logger('AdminLog');

  constructor(
    @InjectRepository(AdminLog)
    private readonly logRepo: Repository<AdminLog>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<AdminRequest>();

    return next.handle().pipe(
      tap({
        // 성공한 요청만 기록한다 — 실패한 시도까지 남기면 "실제로 일어난 일"과
        // 구분되지 않아 추적 시 혼선을 준다
        next: () => {
          if (!MUTATING_METHODS.includes(req.method)) return;
          void this.write(req);
        },
      }),
    );
  }

  private async write(req: AdminRequest): Promise<void> {
    try {
      const targetNum = Number(req.params?.id);
      const reason = req.body?.reason;

      await this.logRepo.save(
        this.logRepo.create({
          // FK만 채우면 되므로 부분 엔티티로 참조한다 (User 전체 조회 불필요)
          admin: req.user ? ({ userNum: req.user.userNum } as User) : null,
          action: `${req.method} ${req.route?.path ?? req.originalUrl}`.slice(
            0,
            100,
          ),
          targetType: req.params?.type ?? null,
          targetNum: Number.isInteger(targetNum) ? targetNum : null,
          reason: typeof reason === 'string' ? reason.slice(0, 255) : null,
        }),
      );
    } catch (error: unknown) {
      // 로그 기록 실패가 관리자 작업 자체를 롤백시키면 안 된다 — 경고만 남기고 통과
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`감사 로그 기록 실패: ${message}`);
    }
  }
}
