import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectRepository } from '@nestjs/typeorm';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Repository } from 'typeorm';
import { Plan } from '../plan/entities/plan.entity';
import {
  AiConversation,
  AiConversationDocument,
  AiConversationMessage,
} from './schemas/ai-conversation.schema';
import {
  ConversationMessageDto,
  CreateConversationDto,
  MAX_MESSAGES,
  UpdateConversationDto,
} from './dto/ai-conversation.dto';

// 일정 하나에 남기는 대화 수 — 넘으면 오래된 대화부터 지운다
export const MAX_CONVERSATIONS_PER_PLAN = 30;
// 목록 제목 — 첫 질문 앞부분
const TITLE_MAX = 40;
const DEFAULT_TITLE = '새 대화';

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: Date | undefined;
}

export interface ConversationDetail extends ConversationSummary {
  planNum: number;
  messages: AiConversationMessage[];
}

// 오래된 메시지부터 버려 상한 안에 넣는다 — 최근 대화가 이어 말하기에 필요하다
function trimMessages(
  messages: ConversationMessageDto[],
): AiConversationMessage[] {
  return messages.slice(-MAX_MESSAGES).map((m) => ({
    role: m.role,
    text: m.text,
    timestamp: m.timestamp ?? null,
  }));
}

function titleOf(messages: AiConversationMessage[]): string {
  const first = messages
    .find((m) => m.role === 'user')
    ?.text.replace(/\s+/g, ' ')
    .trim();
  return first ? first.slice(0, TITLE_MAX) : DEFAULT_TITLE;
}

type Doc = AiConversation & { _id: Types.ObjectId };

function toSummary(doc: Doc): ConversationSummary {
  return { id: String(doc._id), title: doc.title, updatedAt: doc.updatedAt };
}

function toDetail(doc: Doc): ConversationDetail {
  return { ...toSummary(doc), planNum: doc.planNum, messages: doc.messages };
}

@Injectable()
export class AiConversationService {
  constructor(
    @InjectModel(AiConversation.name)
    private readonly model: Model<AiConversationDocument>,
    @InjectRepository(Plan) private readonly planRepo: Repository<Plan>,
  ) {}

  // 남의 일정에 대화를 만들거나 목록을 보지 못하게 — 대화 자체는 userNum으로도 거른다
  private async assertPlanOwner(
    planNum: number,
    userNum: number,
  ): Promise<void> {
    const plan = await this.planRepo.findOne({
      where: { planNum },
      relations: ['user'],
    });
    if (!plan) throw new NotFoundException('일정을 찾을 수 없습니다');
    if (plan.user.userNum !== userNum)
      throw new ForbiddenException('이 일정의 대화를 볼 권한이 없습니다');
  }

  async list(userNum: number, planNum: number): Promise<ConversationSummary[]> {
    await this.assertPlanOwner(planNum, userNum);
    const docs = await this.model
      .find({ userNum, planNum })
      .sort({ updatedAt: -1 })
      .select({ title: 1, updatedAt: 1 })
      .lean<Doc[]>();
    return docs.map(toSummary);
  }

  // 남의 대화는 '없음'으로 답한다 — 있는지 없는지도 알려주지 않는다
  async findOne(id: string, userNum: number): Promise<ConversationDetail> {
    if (!isValidObjectId(id))
      throw new NotFoundException('대화를 찾을 수 없습니다');
    const doc = await this.model.findOne({ _id: id, userNum }).lean<Doc>();
    if (!doc) throw new NotFoundException('대화를 찾을 수 없습니다');
    return toDetail(doc);
  }

  async create(
    userNum: number,
    dto: CreateConversationDto,
  ): Promise<ConversationDetail> {
    await this.assertPlanOwner(dto.planNum, userNum);
    const messages = trimMessages(dto.messages);
    const doc = await this.model.create({
      userNum,
      planNum: dto.planNum,
      title: titleOf(messages),
      messages,
    });
    await this.pruneOld(userNum, dto.planNum);
    return toDetail(doc.toObject() as Doc);
  }

  async update(
    id: string,
    userNum: number,
    dto: UpdateConversationDto,
  ): Promise<ConversationDetail> {
    if (!isValidObjectId(id))
      throw new NotFoundException('대화를 찾을 수 없습니다');
    const messages = trimMessages(dto.messages);
    const doc = await this.model
      .findOneAndUpdate(
        { _id: id, userNum },
        { messages, title: titleOf(messages) },
        { new: true },
      )
      .lean<Doc>();
    if (!doc) throw new NotFoundException('대화를 찾을 수 없습니다');
    return toDetail(doc);
  }

  async remove(id: string, userNum: number): Promise<void> {
    if (!isValidObjectId(id))
      throw new NotFoundException('대화를 찾을 수 없습니다');
    const { deletedCount } = await this.model.deleteOne({ _id: id, userNum });
    if (!deletedCount) throw new NotFoundException('대화를 찾을 수 없습니다');
  }

  // 일정을 지우면 그 일정의 대화도 지운다(PlanService.remove)
  async removeByPlan(planNum: number): Promise<void> {
    await this.model.deleteMany({ planNum });
  }

  // 회원 탈퇴 시 그 사람의 대화를 모두 지운다(AccountService)
  async removeByUser(userNum: number): Promise<void> {
    await this.model.deleteMany({ userNum });
  }

  private async pruneOld(userNum: number, planNum: number): Promise<void> {
    const old = await this.model
      .find({ userNum, planNum })
      .sort({ updatedAt: -1 })
      .skip(MAX_CONVERSATIONS_PER_PLAN)
      .select({ _id: 1 })
      .lean<{ _id: Types.ObjectId }[]>();
    if (old.length > 0)
      await this.model.deleteMany({ _id: { $in: old.map((d) => d._id) } });
  }
}
