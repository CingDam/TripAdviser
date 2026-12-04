import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Response } from 'express';
import {
  ChatRequest,
  GenerateRequest,
  SelectTransitRequest,
  SortRequest,
} from './dto/ai-proxy.dto';

// 일정 자동생성은 다날짜를 한 번에 만드는 무거운 LLM 호출이라 ai-server가 최대 60초(llm_timeout_generate)
// 까지 걸린다. HttpModule 기본 30초로 끊으면 ai-server가 정상 작업 중인데 프록시가 먼저 502로 잘라버린다.
// ai-server 상한(60s)에 네트워크·직렬화 여유를 더해 65초로 둔다 (0으로 끄면 ai-server 행 시 무한 대기)
const GENERATE_TIMEOUT_MS = 65_000;

@Injectable()
export class AiProxyService {
  private readonly logger = new Logger(AiProxyService.name);
  private readonly aiBaseUrl: string;
  private readonly internalSecret: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.aiBaseUrl =
      this.configService.get<string>('FASTAPI_URL') ?? 'http://localhost:8000';
    this.internalSecret =
      this.configService.get<string>('INTERNAL_SECRET') ?? '';

    // 프로덕션에서 INTERNAL_SECRET 미설정 시 서버 시작 거부 — env 누락으로 ai-server가 공개되는 사고 방지
    if (process.env.NODE_ENV === 'production' && !this.internalSecret) {
      throw new Error('INTERNAL_SECRET must be set in production environment');
    }
  }

  // clientIp — 실제 사용자 IP. ai-server rate limit이 Nest 서버 IP 하나로 묶이지 않도록 전달
  private headers(clientIp?: string) {
    return {
      'Content-Type': 'application/json',
      // ai-server 내부 인증 헤더 — INTERNAL_SECRET 미설정 시 개발 환경 폴백
      ...(this.internalSecret && { 'X-Internal-Secret': this.internalSecret }),
      ...(clientIp && { 'X-Client-IP': clientIp }),
    };
  }

  async forwardChat(dto: ChatRequest, clientIp?: string): Promise<unknown> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<unknown>(`${this.aiBaseUrl}/api/chat`, dto, {
          headers: this.headers(clientIp),
        }),
      );
      return response.data;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`ai-server /chat 호출 실패 — ${msg}`);
      throw new BadGatewayException('AI 서버 응답 실패');
    }
  }

  async forwardGenerate(
    dto: GenerateRequest,
    clientIp?: string,
  ): Promise<unknown> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<unknown>(`${this.aiBaseUrl}/api/generate`, dto, {
          headers: this.headers(clientIp),
          // 모듈 기본 30초로는 60초까지 걸리는 generate를 못 기다려 502가 난다 (위 상수 주석 참조)
          timeout: GENERATE_TIMEOUT_MS,
        }),
      );
      return response.data;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`ai-server /generate 호출 실패 — ${msg}`);
      throw new BadGatewayException('AI 서버 응답 실패');
    }
  }

  async pipeStreamChat(
    dto: ChatRequest,
    res: Response,
    clientIp?: string,
  ): Promise<void> {
    // ai-server SSE 스트림을 Node.js IncomingMessage로 받아 클라이언트에 파이프
    try {
      const response = await firstValueFrom(
        this.httpService.post<NodeJS.ReadableStream>(
          `${this.aiBaseUrl}/api/chat/stream`,
          dto,
          {
            headers: this.headers(clientIp),
            responseType: 'stream',
            // SSE 스트림은 연결이 길게 유지되므로 axios 전체 timeout 비활성화
            // 모듈 기본값(30s)이 적용되면 Gemini 응답 중 강제 종료됨
            timeout: 0,
          },
        ),
      );
      await new Promise<void>((resolve, reject) => {
        response.data.pipe(res, { end: true });
        response.data.on('end', resolve);
        response.data.on('error', reject);
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`ai-server /chat/stream 실패 — ${msg}`);
      // 컨트롤러가 SSE 헤더를 먼저 보내므로(flushHeaders) headersSent는 항상 true다 —
      // 그걸로 막으면 ai-server가 422·429로 거절할 때 오류 이벤트 없이 빈 스트림이 닫혀
      // 화면은 답 없이 멈춘다. 응답이 열려 있으면 언제나 알린다
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({ type: 'error', message: 'AI 서버 응답 실패' })}\n\n`,
        );
        res.end();
      }
    }
  }

  async forwardSort(dto: SortRequest, clientIp?: string): Promise<unknown> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<unknown>(`${this.aiBaseUrl}/api/sort`, dto, {
          headers: this.headers(clientIp),
        }),
      );
      return response.data;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`ai-server /sort 호출 실패 — ${msg}`);
      throw new BadGatewayException('AI 서버 응답 실패');
    }
  }

  async forwardSelectTransit(
    dto: SelectTransitRequest,
    clientIp?: string,
  ): Promise<unknown> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<unknown>(
          `${this.aiBaseUrl}/api/select-transit`,
          dto,
          { headers: this.headers(clientIp) },
        ),
      );
      return response.data;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`ai-server /select-transit 호출 실패 — ${msg}`);
      throw new BadGatewayException('AI 서버 응답 실패');
    }
  }
}
