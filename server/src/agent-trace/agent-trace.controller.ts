import { ApiTags } from '@nestjs/swagger';
import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { InternalGuard } from '../common/guards/internal.guard';
import { AgentTrace, AgentTraceDocument } from './schemas/agent-trace.schema';

// ai-server 전용 — 챗봇 턴 기록 저장. 외부 공개 아님(InternalGuard)
@ApiTags('챗봇 기록(내부)')
@Controller('internal/agent-traces')
@UseGuards(InternalGuard)
export class AgentTraceController {
  constructor(
    @InjectModel(AgentTrace.name)
    private readonly traceModel: Model<AgentTraceDocument>,
  ) {}

  // 전역 ValidationPipe(whitelist)는 class DTO에만 적용된다 — 여기는 Mongoose strict 스키마가
  // 정의되지 않은 필드를 버린다. 기록 실패가 ai-server 응답을 막지 않도록 ai-server 쪽은 fire-and-forget
  @Post()
  @HttpCode(204)
  async create(@Body() body: Partial<AgentTrace>): Promise<void> {
    await this.traceModel.create(body);
  }
}
