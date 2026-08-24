import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { User } from '../user/entities/user.entity';
import { Role } from './roles.enum';
import { SuspendUserDto } from './dto/suspend-user.dto';

export interface AdminUserItem {
  userNum: number;
  name: string;
  email: string | null;
  role: Role;
  isVerified: boolean;
  suspendedUntil: Date | null;
  createdAt: Date;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

@Injectable()
export class AdminUserService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
  ) {}

  // 회원 목록 — 최신 가입순. keyword는 이름·이메일 부분 일치
  async findAll(
    page: number,
    limit: number,
    keyword?: string,
  ): Promise<{ data: AdminUserItem[]; total: number }> {
    const qb = this.userRepo
      .createQueryBuilder('u')
      // pw는 절대 선택하지 않는다 — 비밀번호 해시가 응답에 섞이는 것을 원천 차단
      .select([
        'u.userNum',
        'u.name',
        'u.email',
        'u.role',
        'u.isVerified',
        'u.suspendedUntil',
        'u.createdAt',
      ])
      .orderBy('u.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (keyword?.trim()) {
      const kw = `%${keyword.trim()}%`;
      qb.andWhere(
        new Brackets((w) => {
          w.where('u.name LIKE :kw', { kw }).orWhere('u.email LIKE :kw', {
            kw,
          });
        }),
      );
    }

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  // 정지 / 해제 — days=0이면 해제
  async suspend(
    targetNum: number,
    adminNum: number,
    dto: SuspendUserDto,
  ): Promise<void> {
    // 관리자가 스스로를 정지시키면 복구할 방법이 없다
    if (targetNum === adminNum) {
      throw new BadRequestException('본인 계정은 정지할 수 없습니다');
    }

    const user = await this.userRepo.findOne({
      where: { userNum: targetNum },
      select: { userNum: true, role: true },
    });
    if (!user) throw new NotFoundException('사용자를 찾을 수 없습니다');

    // 관리자끼리 서로를 정지시키는 상황을 막는다 — 권한 회수는 DB에서 직접 한다
    if (user.role === Role.Admin) {
      throw new BadRequestException('관리자 계정은 정지할 수 없습니다');
    }

    const suspendedUntil =
      dto.days === 0 ? null : new Date(Date.now() + dto.days * MS_PER_DAY);

    await this.userRepo.update({ userNum: targetNum }, { suspendedUntil });
  }
}
