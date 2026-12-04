import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AiConversationDocument = HydratedDocument<AiConversation>;

// 대화 한 줄 — 화면에 다시 그릴 글자와 시각만 둔다. 지난 대화의 버튼(장소 제안 등)은 시간이 지나면
// 일정과 맞지 않아 저장하지 않는다
@Schema({ _id: false })
export class AiConversationMessage {
  @Prop({ required: true, enum: ['user', 'ai'] }) role: 'user' | 'ai';
  @Prop({ required: true }) text: string;
  @Prop({ type: String, default: null }) timestamp: string | null;
}

const AiConversationMessageSchema = SchemaFactory.createForClass(
  AiConversationMessage,
);

// 일정 하나의 챗봇 대화 하나 — 사용자 본인만 본다(서비스가 userNum으로 거른다)
@Schema({ collection: 'ai_conversations', timestamps: true, strict: true })
export class AiConversation {
  @Prop({ required: true }) userNum: number;
  @Prop({ required: true }) planNum: number; // MySQL tb_plan.plan_num
  @Prop({ required: true }) title: string;
  @Prop({ type: [AiConversationMessageSchema], default: [] })
  messages: AiConversationMessage[];
  createdAt?: Date;
  updatedAt?: Date;
}

export const AiConversationSchema =
  SchemaFactory.createForClass(AiConversation);

// 목록 조회(내 일정의 대화, 최근 순)
AiConversationSchema.index({ userNum: 1, planNum: 1, updatedAt: -1 });
