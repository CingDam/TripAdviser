import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  AiConversationService,
  MAX_CONVERSATIONS_PER_PLAN,
} from './ai-conversation.service';
import { AiConversation } from './schemas/ai-conversation.schema';
import { Plan } from '../plan/entities/plan.entity';
import { MAX_MESSAGES } from './dto/ai-conversation.dto';

const OWNER = 1;
const OTHER = 2;
const ID = '64b7f0c2a1b2c3d4e5f60718';

// Mongoose 쿼리 체인 대역 — find().sort().select().skip().lean() 어느 순서로 불러도 결과를 돌려준다
function chain(result: unknown) {
  const q: Record<string, jest.Mock> = {};
  for (const k of ['sort', 'select', 'skip']) q[k] = jest.fn(() => q);
  q.lean = jest.fn().mockResolvedValue(result);
  return q;
}

const mockModel = () => ({
  find: jest.fn(() => chain([])),
  findOne: jest.fn(() => chain(null)),
  findOneAndUpdate: jest.fn(() => chain(null)),
  create: jest.fn((doc: Record<string, unknown>) =>
    Promise.resolve({ toObject: () => ({ _id: ID, ...doc }) }),
  ),
  deleteOne: jest.fn().mockResolvedValue({ deletedCount: 0 }),
  deleteMany: jest.fn().mockResolvedValue({ deletedCount: 0 }),
});

const mockPlanRepo = () => ({ findOne: jest.fn() });

const msg = (role: 'user' | 'ai', text: string) => ({
  role,
  text,
  timestamp: '10:00',
});

describe('AiConversationService', () => {
  let service: AiConversationService;
  let model: ReturnType<typeof mockModel>;
  let planRepo: ReturnType<typeof mockPlanRepo>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AiConversationService,
        { provide: getModelToken(AiConversation.name), useFactory: mockModel },
        { provide: getRepositoryToken(Plan), useFactory: mockPlanRepo },
      ],
    }).compile();
    service = module.get(AiConversationService);
    model = module.get(getModelToken(AiConversation.name));
    planRepo = module.get(getRepositoryToken(Plan));
    planRepo.findOne.mockResolvedValue({
      planNum: 7,
      user: { userNum: OWNER },
    });
  });

  // ── 정상 경로 ──────────────────────────────────────────────────────────────

  it('대화를 만들면 첫 질문을 제목으로 저장한다', async () => {
    const result = await service.create(OWNER, {
      planNum: 7,
      messages: [
        msg('ai', '안녕하세요'),
        msg('user', '둘째 날   맛집 추천해줘'),
        msg('ai', '네'),
      ],
    });
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userNum: OWNER,
        planNum: 7,
        title: '둘째 날 맛집 추천해줘',
      }),
    );
    expect(result.id).toBe(ID);
  });

  it('메시지가 상한을 넘으면 최근 것만 남긴다', async () => {
    const many = Array.from({ length: MAX_MESSAGES + 5 }, (_, i) =>
      msg('user', `m${i}`),
    );
    await service.create(OWNER, { planNum: 7, messages: many });
    const saved = model.create.mock.calls[0][0] as {
      messages: { text: string }[];
    };
    expect(saved.messages).toHaveLength(MAX_MESSAGES);
    expect(saved.messages[0].text).toBe('m5');
  });

  it('일정의 대화가 상한을 넘으면 오래된 대화를 지운다', async () => {
    const old = [{ _id: 'a' }, { _id: 'b' }];
    model.find.mockReturnValueOnce(chain(old));
    await service.create(OWNER, { planNum: 7, messages: [msg('user', 'q')] });
    const pruneQuery = model.find.mock.results[0].value as ReturnType<
      typeof chain
    >;
    expect(pruneQuery.skip).toHaveBeenCalledWith(MAX_CONVERSATIONS_PER_PLAN);
    expect(model.deleteMany).toHaveBeenCalledWith({ _id: { $in: ['a', 'b'] } });
  });

  // ── 소유권 — 남의 일정·대화는 보지도 고치지도 못한다 ──────────────────────

  it('남의 일정 대화 목록은 거부하고 조회하지 않는다', async () => {
    await expect(service.list(OTHER, 7)).rejects.toThrow(ForbiddenException);
    expect(model.find).not.toHaveBeenCalled();
  });

  it('남의 일정에는 대화를 만들 수 없다', async () => {
    await expect(
      service.create(OTHER, { planNum: 7, messages: [msg('user', 'q')] }),
    ).rejects.toThrow(ForbiddenException);
    expect(model.create).not.toHaveBeenCalled();
  });

  it('없는 일정이면 NotFound', async () => {
    planRepo.findOne.mockResolvedValue(null);
    await expect(service.list(OWNER, 99)).rejects.toThrow(NotFoundException);
  });

  it('대화 조회·수정·삭제는 내 userNum으로만 찾는다 — 남의 대화는 없음으로 답한다', async () => {
    await expect(service.findOne(ID, OTHER)).rejects.toThrow(NotFoundException);
    expect(model.findOne).toHaveBeenCalledWith({ _id: ID, userNum: OTHER });

    await expect(service.update(ID, OTHER, { messages: [] })).rejects.toThrow(
      NotFoundException,
    );
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: ID, userNum: OTHER },
      expect.anything(),
      expect.anything(),
    );

    await expect(service.remove(ID, OTHER)).rejects.toThrow(NotFoundException);
    expect(model.deleteOne).toHaveBeenCalledWith({ _id: ID, userNum: OTHER });
  });

  it('형식이 틀린 id는 DB를 부르지 않고 NotFound', async () => {
    await expect(service.findOne('not-an-id', OWNER)).rejects.toThrow(
      NotFoundException,
    );
    expect(model.findOne).not.toHaveBeenCalled();
  });
});
