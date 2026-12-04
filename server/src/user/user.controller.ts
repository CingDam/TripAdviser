import { ApiTags } from '@nestjs/swagger';
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Body,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserService } from './user.service';
import { S3Service } from '../common/s3.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { Throttle } from '@nestjs/throttler';
import { AccountService } from './account.service';
import { DeleteAccountDto } from './dto/delete-account.dto';

interface AuthRequest {
  user: { userNum: number };
}

@ApiTags('사용자')
@Controller('user')
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly s3Service: S3Service,
    private readonly accountService: AccountService,
  ) {}

  // GET /api/user/me — 로그인한 사용자 프로필 조회
  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  getMe(@Req() req: AuthRequest) {
    return this.userService.findOne(req.user.userNum);
  }

  // PATCH /api/user/me — 닉네임·프로필 이미지 수정
  @Patch('me')
  @UseGuards(AuthGuard('jwt'))
  @UseInterceptors(
    FileInterceptor('profileImg', {
      fileFilter: (_, file, cb) => {
        cb(null, file.mimetype.startsWith('image/'));
      },
      limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
    }),
  )
  async updateMe(
    @Req() req: AuthRequest,
    @Body() dto: UpdateUserDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    let profileImgUrl: string | undefined;
    if (file) {
      profileImgUrl = await this.s3Service.uploadFile(file, 'profile');
    }
    return this.userService.update(req.user.userNum, dto, profileImgUrl);
  }

  // DELETE /api/user/me — 회원 탈퇴(즉시). 비밀번호 대입을 막으려고 분당 5회
  @Delete('me')
  @UseGuards(AuthGuard('jwt'))
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @HttpCode(204)
  deleteMe(@Req() req: AuthRequest, @Body() dto: DeleteAccountDto) {
    return this.accountService.deleteAccount(req.user.userNum, dto);
  }
}
