import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AgentTraceDocument = HydratedDocument<AgentTrace>;

// 챗봇 에이전트 한 턴 기록 — 실패 궤적 분석(ToolSmith 1단계)과 토큰 비용 계측용.
// ai-server가 턴 종료 시 보내 오며, 스키마는 ai-server/services/agent_trace.py의 to_doc과 맞춘다
@Schema({ timestamps: { createdAt: true, updatedAt: false }, strict: true })
export class AgentTrace {
  @Prop({ required: true }) question: string;
  @Prop({ default: '' }) city: string;
  @Prop({ default: 0 }) historyTurns: number;
  @Prop({ default: 0 }) dayCount: number;
  // done | max_steps | error | aborted
  @Prop({ required: true }) outcome: string;
  @Prop({ type: String, default: null }) errorType: string | null;
  @Prop({ default: 0 }) steps: number;
  @Prop({ type: [Object], default: [] }) toolCalls: Record<string, unknown>[];
  @Prop({ type: [String], default: [] }) flags: string[];
  @Prop({ default: false }) hasAction: boolean;
  @Prop({ default: '' }) replyPreview: string;
  @Prop({ default: 0 }) replyLength: number;
  @Prop({ type: Object, default: {} }) tokens: Record<string, unknown>;
  @Prop({ default: 0 }) latencyMs: number;
  createdAt?: Date;
}

export const AgentTraceSchema = SchemaFactory.createForClass(AgentTrace);

// 30일 후 자동 삭제 — 사용자 질문 원문이 들어 있어 무기한 보관하지 않는다
AgentTraceSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 30 },
);
// 실패 신호별 조회용
AgentTraceSchema.index({ flags: 1, createdAt: -1 });
