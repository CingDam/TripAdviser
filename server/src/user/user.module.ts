import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { CommunityImage } from '../community/entities/community-image.entity';
import { Message, MessageSchema } from '../chat/schemas/message.schema';
import { AiConversationModule } from '../ai-conversation/ai-conversation.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { AccountService } from './account.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, CommunityImage]),
    // 탈퇴 시 채팅 메시지를 지우려고 같은 모델을 등록한다
    MongooseModule.forFeature([{ name: Message.name, schema: MessageSchema }]),
    AiConversationModule,
  ],
  controllers: [UserController],
  providers: [UserService, AccountService],
})
export class UserModule {}
