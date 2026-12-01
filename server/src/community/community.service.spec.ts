import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CommunityService } from './community.service';
import { Community } from './entities/community.entity';
import { Comment } from './entities/comment.entity';
import { CommunityLike } from './entities/community-like.entity';
import { CommunityImage } from './entities/community-image.entity';
import { Report } from './entities/report.entity';
import { Plan } from '../plan/entities/plan.entity';
import { S3Service } from '../common/s3.service';
import { NotificationGateway } from '../notification/notification.gateway';

const AUTHOR = 1;
const OTHER_USER = 99;
const ACTOR_NAME = '홍길동';

const mockRepo = () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  count: jest.fn(),
  create: jest.fn((data: unknown) => data),
  save: jest.fn((data: unknown) => data),
  remove: jest.fn(),
  softRemove: jest.fn(),
  createQueryBuilder: jest.fn(),
  increment: jest.fn(),
  manager: { transaction: jest.fn() },
});

// 실제 S3Service의 메서드 3개를 모두 채운다 — 일부만 mock하면 이미지가 있는
// 게시글 삭제 분기를 테스트에 추가하는 순간 undefined 호출로 깨진다
const mockS3 = () => ({
  uploadFile: jest.fn(),
  deleteFile: jest.fn(),
  urlToKey: jest.fn((url: string) => url),
});

const mockGateway = () => ({
  sendToUser: jest.fn(),
});

describe('CommunityService', () => {
  let service: CommunityService;
  let communityRepo: ReturnType<typeof mockRepo>;
  let commentRepo: ReturnType<typeof mockRepo>;
  let likeRepo: ReturnType<typeof mockRepo>;
  let reportRepo: ReturnType<typeof mockRepo>;
  let gateway: ReturnType<typeof mockGateway>;
  let s3: ReturnType<typeof mockS3>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommunityService,
        { provide: getRepositoryToken(Community), useFactory: mockRepo },
        { provide: getRepositoryToken(Comment), useFactory: mockRepo },
        { provide: getRepositoryToken(CommunityLike), useFactory: mockRepo },
        { provide: getRepositoryToken(CommunityImage), useFactory: mockRepo },
        { provide: getRepositoryToken(Report), useFactory: mockRepo },
        { provide: getRepositoryToken(Plan), useFactory: mockRepo },
        { provide: S3Service, useFactory: mockS3 },
        { provide: NotificationGateway, useFactory: mockGateway },
      ],
    }).compile();

    service = module.get<CommunityService>(CommunityService);
    communityRepo = module.get(getRepositoryToken(Community));
    commentRepo = module.get(getRepositoryToken(Comment));
    likeRepo = module.get(getRepositoryToken(CommunityLike));
    reportRepo = module.get(getRepositoryToken(Report));
    gateway = module.get(NotificationGateway);
    s3 = module.get(S3Service);
  });

  // ── 좋아요 토글 ────────────────────────────────────────────────────────────
  // uq_community_like 제약이 DB에 있지만, 서비스 레벨에서도 중복이 생기지 않아야 한다
  // (제약에만 의존하면 500 에러로 나가고 토글 UX가 깨진다)

  describe('toggleLike', () => {
    it('이미 좋아요한 상태면 취소하고 liked:false를 반환한다', async () => {
      const existing = { likeNum: 1 };
      likeRepo.findOne.mockResolvedValue(existing);

      const result = await service.toggleLike(1, OTHER_USER, ACTOR_NAME);

      expect(result).toEqual({ liked: false });
      expect(likeRepo.remove).toHaveBeenCalledWith(existing);
      // 취소는 새 좋아요를 만들지 않는다
      expect(likeRepo.save).not.toHaveBeenCalled();
    });

    it('좋아요가 없으면 생성하고 liked:true를 반환한다', async () => {
      likeRepo.findOne.mockResolvedValue(null);
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        title: '글제목',
        user: { userNum: AUTHOR },
      });

      const result = await service.toggleLike(1, OTHER_USER, ACTOR_NAME);

      expect(result).toEqual({ liked: true });
      expect(likeRepo.save).toHaveBeenCalled();
      expect(likeRepo.remove).not.toHaveBeenCalled();
    });

    it('게시글이 없으면 NotFoundException을 던진다', async () => {
      likeRepo.findOne.mockResolvedValue(null);
      communityRepo.findOne.mockResolvedValue(null);

      await expect(
        service.toggleLike(1, OTHER_USER, ACTOR_NAME),
      ).rejects.toThrow(NotFoundException);
    });

    it('타인의 글에 좋아요하면 작성자에게 알림을 보낸다', async () => {
      likeRepo.findOne.mockResolvedValue(null);
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        title: '글제목',
        user: { userNum: AUTHOR },
      });

      await service.toggleLike(1, OTHER_USER, ACTOR_NAME);

      expect(gateway.sendToUser).toHaveBeenCalledWith(AUTHOR, {
        type: 'like',
        communityNum: 1,
        communityTitle: '글제목',
        actorName: ACTOR_NAME,
      });
    });

    it('자기 글에 좋아요하면 알림을 보내지 않는다', async () => {
      likeRepo.findOne.mockResolvedValue(null);
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        title: '내글',
        user: { userNum: AUTHOR },
      });

      await service.toggleLike(1, AUTHOR, ACTOR_NAME);

      expect(gateway.sendToUser).not.toHaveBeenCalled();
    });

    it('좋아요 취소 시에는 알림을 보내지 않는다', async () => {
      likeRepo.findOne.mockResolvedValue({ likeNum: 1 });

      await service.toggleLike(1, OTHER_USER, ACTOR_NAME);

      expect(gateway.sendToUser).not.toHaveBeenCalled();
    });
  });

  // ── 댓글 ──────────────────────────────────────────────────────────────────

  describe('createComment', () => {
    beforeEach(() => {
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        title: '글제목',
        user: { userNum: AUTHOR },
      });
    });

    it('게시글이 없으면 NotFoundException을 던진다', async () => {
      communityRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createComment(1, OTHER_USER, ACTOR_NAME, { content: '댓글' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('부모 댓글이 존재하지 않으면 NotFoundException을 던진다', async () => {
      commentRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createComment(1, OTHER_USER, ACTOR_NAME, {
          content: '대댓글',
          parentCommentNum: 123,
        }),
      ).rejects.toThrow(NotFoundException);
      expect(commentRepo.save).not.toHaveBeenCalled();
    });

    it('최상위 댓글은 parent가 null로 저장된다', async () => {
      await service.createComment(1, OTHER_USER, ACTOR_NAME, {
        content: '댓글',
      });

      const created = commentRepo.create.mock.calls[0][0] as {
        parent: unknown;
      };
      expect(created.parent).toBeNull();
    });

    it('대댓글은 parent에 부모 댓글 참조가 저장된다', async () => {
      commentRepo.findOne.mockResolvedValue({ commentNum: 123 });

      await service.createComment(1, OTHER_USER, ACTOR_NAME, {
        content: '대댓글',
        parentCommentNum: 123,
      });

      const created = commentRepo.create.mock.calls[0][0] as {
        parent: { commentNum: number };
      };
      expect(created.parent).toEqual({ commentNum: 123 });
    });

    it('자기 글에 댓글을 달면 알림을 보내지 않는다', async () => {
      await service.createComment(1, AUTHOR, ACTOR_NAME, { content: '댓글' });

      expect(gateway.sendToUser).not.toHaveBeenCalled();
    });

    it('타인의 글에 댓글을 달면 작성자에게 알림을 보낸다', async () => {
      await service.createComment(1, OTHER_USER, ACTOR_NAME, {
        content: '댓글',
      });

      expect(gateway.sendToUser).toHaveBeenCalledWith(
        AUTHOR,
        expect.objectContaining({ type: 'comment' }),
      );
    });
  });

  describe('updateComment / removeComment', () => {
    it('작성자가 아니면 수정할 수 없다', async () => {
      commentRepo.findOne.mockResolvedValue({
        commentNum: 1,
        user: { userNum: AUTHOR },
      });

      await expect(
        service.updateComment(1, OTHER_USER, '수정'),
      ).rejects.toThrow(ForbiddenException);
      expect(commentRepo.save).not.toHaveBeenCalled();
    });

    it('작성자가 아니면 삭제할 수 없다', async () => {
      commentRepo.findOne.mockResolvedValue({
        commentNum: 1,
        user: { userNum: AUTHOR },
      });

      await expect(service.removeComment(1, OTHER_USER)).rejects.toThrow(
        ForbiddenException,
      );
      expect(commentRepo.softRemove).not.toHaveBeenCalled();
    });
  });

  // ── 게시글 수정·삭제 권한 ─────────────────────────────────────────────────

  describe('update / remove', () => {
    it('작성자가 아니면 게시글을 수정할 수 없다', async () => {
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        user: { userNum: AUTHOR },
      });

      await expect(
        service.update(1, OTHER_USER, { title: '수정' }),
      ).rejects.toThrow(ForbiddenException);
      expect(communityRepo.save).not.toHaveBeenCalled();
    });

    it('작성자가 아니면 게시글을 삭제할 수 없다', async () => {
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        user: { userNum: AUTHOR },
        images: [],
      });

      await expect(service.remove(1, OTHER_USER)).rejects.toThrow(
        ForbiddenException,
      );
      expect(communityRepo.softRemove).not.toHaveBeenCalled();
    });

    it('게시글 삭제 시 첨부 이미지를 S3에서 먼저 지운다', async () => {
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        user: { userNum: AUTHOR },
        images: [
          { imageUrl: 'https://cdn/a.jpg' },
          { imageUrl: 'https://cdn/b.jpg' },
        ],
      });

      await service.remove(1, AUTHOR);

      // DB CASCADE로 image 레코드가 지워지기 전에 S3 객체를 삭제해야 고아 파일이 남지 않는다
      expect(s3.deleteFile).toHaveBeenCalledTimes(2);
      expect(communityRepo.softRemove).toHaveBeenCalled();
    });

    it('S3 삭제가 실패해도 게시글 삭제는 진행한다', async () => {
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        user: { userNum: AUTHOR },
        images: [{ imageUrl: 'https://cdn/a.jpg' }],
      });
      // allSettled를 쓰므로 개별 실패가 전체를 막지 않아야 한다
      s3.deleteFile.mockRejectedValue(new Error('S3 다운'));

      await expect(service.remove(1, AUTHOR)).resolves.toBeUndefined();
      expect(communityRepo.softRemove).toHaveBeenCalled();
    });
  });

  // ── 신고 중복 방지 ────────────────────────────────────────────────────────

  describe('reportPost', () => {
    it('이미 신고한 게시글이면 ConflictException을 던진다', async () => {
      communityRepo.findOne.mockResolvedValue({ communityNum: 1 });
      reportRepo.findOne.mockResolvedValue({ reportNum: 1 });

      await expect(service.reportPost(1, OTHER_USER, '사유')).rejects.toThrow(
        ConflictException,
      );
      expect(reportRepo.save).not.toHaveBeenCalled();
    });

    it('처음 신고하면 저장한다', async () => {
      communityRepo.findOne.mockResolvedValue({ communityNum: 1 });
      reportRepo.findOne.mockResolvedValue(null);

      await service.reportPost(1, OTHER_USER, '스팸');

      expect(reportRepo.save).toHaveBeenCalled();
      // 게시글 신고이므로 comment는 null이어야 한다 (댓글 신고와 구분되는 키)
      const created = reportRepo.create.mock.calls[0][0] as {
        comment: unknown;
        reason: string;
      };
      expect(created.comment).toBeNull();
      expect(created.reason).toBe('스팸');
    });

    it('게시글이 없으면 NotFoundException을 던진다', async () => {
      communityRepo.findOne.mockResolvedValue(null);

      await expect(service.reportPost(1, OTHER_USER, null)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('reportComment', () => {
    it('이미 신고한 댓글이면 ConflictException을 던진다', async () => {
      commentRepo.findOne.mockResolvedValue({ commentNum: 1 });
      reportRepo.findOne.mockResolvedValue({ reportNum: 1 });

      await expect(
        service.reportComment(1, OTHER_USER, '사유'),
      ).rejects.toThrow(ConflictException);
      expect(reportRepo.save).not.toHaveBeenCalled();
    });

    it('처음 신고하면 community를 null로 저장한다', async () => {
      commentRepo.findOne.mockResolvedValue({ commentNum: 1 });
      reportRepo.findOne.mockResolvedValue(null);

      await service.reportComment(1, OTHER_USER, null);

      const created = reportRepo.create.mock.calls[0][0] as {
        community: unknown;
      };
      expect(created.community).toBeNull();
    });
  });

  describe('findMeta', () => {
    it('링크 미리보기 요약을 주고 조회수는 올리지 않는다', async () => {
      communityRepo.findOne.mockResolvedValue({
        communityNum: 1,
        title: '시즈오카 2박 3일 후기',
        content: '첫날은\n슨푸성 공원부터   걸었어요.',
        user: { name: ACTOR_NAME },
        city: { cityName: '시즈오카', imageUrl: 'city.jpg' },
        images: [{ imageUrl: 'post.jpg' }],
      });

      await expect(service.findMeta(1)).resolves.toEqual({
        title: '시즈오카 2박 3일 후기',
        excerpt: '첫날은 슨푸성 공원부터 걸었어요.',
        cityName: '시즈오카',
        imageUrl: 'post.jpg',
        authorName: ACTOR_NAME,
      });
      expect(communityRepo.increment).not.toHaveBeenCalled();
    });

    it('첨부 사진이 없으면 도시 사진', async () => {
      communityRepo.findOne.mockResolvedValue({
        title: 't',
        content: 'c',
        user: { name: ACTOR_NAME },
        city: { cityName: '도쿄', imageUrl: 'city.jpg' },
        images: [],
      });
      await expect(service.findMeta(1)).resolves.toMatchObject({
        imageUrl: 'city.jpg',
      });
    });
  });
});
