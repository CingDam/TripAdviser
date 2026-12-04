import { Test } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { PassThrough, Readable } from 'stream';
import { of, throwError } from 'rxjs';
import { Response } from 'express';
import { AiProxyService } from './ai-proxy.service';
import { ChatRequest } from './dto/ai-proxy.dto';

const DTO = { message: '안녕', city: '시즈오카' } as ChatRequest;
const ERROR_EVENT = `data: ${JSON.stringify({ type: 'error', message: 'AI 서버 응답 실패' })}\n\n`;

// 컨트롤러가 SSE 헤더를 먼저 보낸 뒤의 응답 — headersSent가 이미 true인 상태로 만든다
function sseResponse() {
  const res = new PassThrough();
  const chunks: string[] = [];
  res.on('data', (c: Buffer) => chunks.push(c.toString()));
  Object.assign(res, { headersSent: true });
  return { res: res as unknown as Response, body: () => chunks.join('') };
}

describe('AiProxyService.pipeStreamChat', () => {
  let service: AiProxyService;
  const post = jest.fn();

  beforeEach(async () => {
    post.mockReset();
    const module = await Test.createTestingModule({
      providers: [
        AiProxyService,
        { provide: HttpService, useValue: { post } },
        { provide: ConfigService, useValue: { get: jest.fn(() => undefined) } },
      ],
    }).compile();
    service = module.get(AiProxyService);
  });

  it('ai-server 스트림을 그대로 넘긴다', async () => {
    const upstream =
      'data: {"type":"token","text":"안녕"}\n\ndata: {"type":"done","reply":"안녕"}\n\n';
    post.mockReturnValue(of({ data: Readable.from([upstream]) }));
    const { res, body } = sseResponse();

    await service.pipeStreamChat(DTO, res);

    expect(body()).toBe(upstream);
  });

  it('ai-server가 거절하면(422 등) 헤더를 이미 보냈어도 오류 이벤트를 보내고 닫는다', async () => {
    post.mockReturnValue(
      throwError(() => new Error('Request failed with status code 422')),
    );
    const { res, body } = sseResponse();

    await service.pipeStreamChat(DTO, res);

    expect(body()).toBe(ERROR_EVENT);
    expect(res.writableEnded).toBe(true);
  });

  it('이미 닫힌 응답에는 쓰지 않는다', async () => {
    post.mockReturnValue(throwError(() => new Error('socket hang up')));
    const { res } = sseResponse();
    res.end();
    const write = jest.spyOn(res, 'write');

    await service.pipeStreamChat(DTO, res);

    expect(write).not.toHaveBeenCalled();
  });
});
