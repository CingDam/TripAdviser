import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InjectRepository } from '@nestjs/typeorm';
import { Model } from 'mongoose';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { CommunityImage } from '../community/entities/community-image.entity';
import { Message, MessageDocument } from '../chat/schemas/message.schema';
import { AiConversationService } from '../ai-conversation/ai-conversation.service';
import { S3Service } from '../common/s3.service';
import {
  DELETE_CONFIRM_TEXT,
  DeleteAccountDto,
} from './dto/delete-account.dto';

// 회원 탈퇴 — 즉시, 되돌릴 수 없다. 일정·게시글·댓글·리뷰·좋아요·소셜 연결은
// tb_user를 지우면 DB 외래키(ON DELETE CASCADE)가 함께 지운다
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(CommunityImage)
    private readonly imageRepo: Repository<CommunityImage>,
    @InjectModel(Message.name)
    private readonly messageModel: Model<MessageDocument>,
    private readonly conversations: AiConversationService,
    private readonly s3: S3Service,
  ) {}

  async deleteAccount(userNum: number, dto: DeleteAccountDto): Promise<void> {
    const user = await this.userRepo.findOneBy({ userNum });
    if (!user) throw new NotFoundException('사용자를 찾을 수 없습니다');

    // 본인 확인 — 로그인된 기기를 남이 쓰는 경우를 막는다. 아무것도 지우기 전에 끝낸다
    if (user.pw) {
      const ok =
        !!dto.password && (await bcrypt.compare(dto.password, user.pw));
      if (!ok) throw new UnauthorizedException('비밀번호가 맞지 않습니다');
    } else if (dto.confirmText?.trim() !== DELETE_CONFIRM_TEXT) {
      throw new BadRequestException(`'${DELETE_CONFIRM_TEXT}'를 입력해 주세요`);
    }

    // 지울 업로드 파일은 행이 사라지기 전에 모은다(지운 게시글 포함)
    const images = await this.imageRepo.find({
      where: { community: { user: { userNum } } },
      withDeleted: true,
    });
    const fileUrls = [user.profileImg, ...images.map((i) => i.imageUrl)];

    // MongoDB를 먼저 — MySQL을 먼저 지우고 여기서 실패하면 대화·채팅이 주인 없이 남는다.
    // 이 순서면 실패해도 계정이 남아 다시 탈퇴할 수 있다
    await this.conversations.removeByUser(userNum);
    await this.messageModel.deleteMany({ userNum });

    await this.userRepo.delete({ userNum });

    // 파일은 마지막에 — 실패해도 탈퇴는 끝났다(파일 이름은 추측할 수 없는 값이라 남아도 찾기 어렵다).
    // 소셜 프로필 사진처럼 우리 저장소가 아닌 주소는 건너뛴다
    const keys = fileUrls
      .filter((url): url is string => !!url)
      .map((url) => ({ url, key: this.s3.urlToKey(url) }))
      .filter(({ url, key }) => key !== url)
      .map(({ key }) => key);
    const results = await Promise.allSettled(
      keys.map((key) => this.s3.deleteFile(key)),
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0)
      this.logger.warn(`탈퇴 회원 ${userNum} 파일 ${failed}개 삭제 실패`);
  }
}
