import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AccountService } from './account.service';
import { User } from './entities/user.entity';
import { CommunityImage } from '../community/entities/community-image.entity';
import { Message } from '../chat/schemas/message.schema';
import { AiConversationService } from '../ai-conversation/ai-conversation.service';
import { S3Service } from '../common/s3.service';

const USER = 3;
const PUBLIC = 'https://pub.example.test';
// 테스트 속도용 낮은 salt round
const TEST_SALT_ROUNDS = 4;

describe('AccountService.deleteAccount', () => {
  let service: AccountService;
  // 지운 순서를 한 줄로 기록한다 — MongoDB가 MySQL보다 먼저여야 한다
  let calls: string[];
  const userRepo = { findOneBy: jest.fn(), delete: jest.fn() };
  const imageRepo = { find: jest.fn() };
  const messageModel = { deleteMany: jest.fn() };
  const conversations = { removeByUser: jest.fn() };
  const s3 = {
    urlToKey: jest.fn((url: string) => url.replace(`${PUBLIC}/`, '')),
    deleteFile: jest.fn(),
  };

  beforeEach(async () => {
    calls = [];
    jest.clearAllMocks();
    imageRepo.find.mockResolvedValue([
      { imageUrl: `${PUBLIC}/community/a.jpg` },
    ]);
    conversations.removeByUser.mockImplementation(() => {
      calls.push('conversations');
      return Promise.resolve();
    });
    messageModel.deleteMany.mockImplementation(() => {
      calls.push('messages');
      return Promise.resolve({ deletedCount: 1 });
    });
    userRepo.delete.mockImplementation(() => {
      calls.push('user');
      return Promise.resolve({ affected: 1 });
    });
    s3.deleteFile.mockResolvedValue(undefined);

    const module = await Test.createTestingModule({
      providers: [
        AccountService,
        { provide: getRepositoryToken(User), useValue: userRepo },
        { provide: getRepositoryToken(CommunityImage), useValue: imageRepo },
        { provide: getModelToken(Message.name), useValue: messageModel },
        { provide: AiConversationService, useValue: conversations },
        { provide: S3Service, useValue: s3 },
      ],
    }).compile();
    service = module.get(AccountService);
  });

  const withPassword = async (plain: string) => ({
    userNum: USER,
    pw: await bcrypt.hash(plain, TEST_SALT_ROUNDS),
    profileImg: `${PUBLIC}/profile/me.jpg`,
  });

  // ── 정상 경로 ──────────────────────────────────────────────────────────────

  it('비밀번호가 맞으면 대화·채팅을 먼저, 그다음 회원을 지운다', async () => {
    userRepo.findOneBy.mockResolvedValue(await withPassword('secret-1'));
    await service.deleteAccount(USER, { password: 'secret-1' });
    expect(calls).toEqual(['conversations', 'messages', 'user']);
    expect(messageModel.deleteMany).toHaveBeenCalledWith({ userNum: USER });
    expect(userRepo.delete).toHaveBeenCalledWith({ userNum: USER });
  });

  it('우리 저장소의 프로필·게시글 이미지만 지운다', async () => {
    userRepo.findOneBy.mockResolvedValue({
      userNum: USER,
      pw: null,
      profileImg: 'https://lh3.googleusercontent.com/a/photo', // 소셜 프로필 — 건드리지 않는다
    });
    await service.deleteAccount(USER, { confirmText: '탈퇴' });
    expect(s3.deleteFile.mock.calls).toEqual([['community/a.jpg']]);
  });

  // ── 본인 확인 — 실패하면 아무것도 지우지 않는다 ──────────────────────────

  it('비밀번호가 틀리면 거부하고 아무것도 지우지 않는다', async () => {
    userRepo.findOneBy.mockResolvedValue(await withPassword('secret-1'));
    await expect(
      service.deleteAccount(USER, { password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(calls).toEqual([]);
  });

  it('비밀번호가 있는 계정은 비밀번호 없이 탈퇴할 수 없다', async () => {
    userRepo.findOneBy.mockResolvedValue(await withPassword('secret-1'));
    await expect(
      service.deleteAccount(USER, { confirmText: '탈퇴' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(calls).toEqual([]);
  });

  it("소셜 전용 계정은 '탈퇴'를 입력해야 한다", async () => {
    userRepo.findOneBy.mockResolvedValue({
      userNum: USER,
      pw: null,
      profileImg: null,
    });
    await expect(
      service.deleteAccount(USER, { confirmText: '탈퇴할래' }),
    ).rejects.toThrow(BadRequestException);
    expect(calls).toEqual([]);
  });

  it('없는 회원이면 NotFound', async () => {
    userRepo.findOneBy.mockResolvedValue(null);
    await expect(service.deleteAccount(USER, {})).rejects.toThrow(
      NotFoundException,
    );
  });

  // ── 실패 순서 ──────────────────────────────────────────────────────────────

  it('대화 삭제가 실패하면 회원을 지우지 않는다 — 다시 탈퇴할 수 있게', async () => {
    userRepo.findOneBy.mockResolvedValue({
      userNum: USER,
      pw: null,
      profileImg: null,
    });
    conversations.removeByUser.mockRejectedValue(new Error('mongo down'));
    await expect(
      service.deleteAccount(USER, { confirmText: '탈퇴' }),
    ).rejects.toThrow('mongo down');
    expect(userRepo.delete).not.toHaveBeenCalled();
  });

  it('파일 삭제가 실패해도 탈퇴는 끝난다', async () => {
    userRepo.findOneBy.mockResolvedValue({
      userNum: USER,
      pw: null,
      profileImg: null,
    });
    s3.deleteFile.mockRejectedValue(new Error('r2 down'));
    await expect(
      service.deleteAccount(USER, { confirmText: '탈퇴' }),
    ).resolves.toBeUndefined();
    expect(userRepo.delete).toHaveBeenCalled();
  });
});
