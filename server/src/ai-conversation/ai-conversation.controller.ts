import { ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AiConversationService } from './ai-conversation.service';
import {
  CreateConversationDto,
  UpdateConversationDto,
} from './dto/ai-conversation.dto';

interface AuthRequest {
  user: { userNum: number };
}

// 일정별 챗봇 대화 기록 — 로그인한 본인 것만
@ApiTags('AI 대화 기록')
@Controller('ai-conversations')
@UseGuards(AuthGuard('jwt'))
export class AiConversationController {
  constructor(private readonly service: AiConversationService) {}

  @Get()
  list(
    @Req() req: AuthRequest,
    @Query('planNum', ParseIntPipe) planNum: number,
  ) {
    return this.service.list(req.user.userNum, planNum);
  }

  @Get(':id')
  findOne(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.service.findOne(id, req.user.userNum);
  }

  @Post()
  create(@Req() req: AuthRequest, @Body() dto: CreateConversationDto) {
    return this.service.create(req.user.userNum, dto);
  }

  @Patch(':id')
  update(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: UpdateConversationDto,
  ) {
    return this.service.update(id, req.user.userNum, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.service.remove(id, req.user.userNum);
  }
}
