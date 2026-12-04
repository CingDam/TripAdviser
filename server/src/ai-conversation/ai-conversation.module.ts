import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Plan } from '../plan/entities/plan.entity';
import { AiConversationController } from './ai-conversation.controller';
import { AiConversationService } from './ai-conversation.service';
import {
  AiConversation,
  AiConversationSchema,
} from './schemas/ai-conversation.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AiConversation.name, schema: AiConversationSchema },
    ]),
    TypeOrmModule.forFeature([Plan]),
  ],
  controllers: [AiConversationController],
  providers: [AiConversationService],
  // 일정 삭제 시 대화도 지우려고 PlanModule이 쓴다
  exports: [AiConversationService],
})
export class AiConversationModule {}
