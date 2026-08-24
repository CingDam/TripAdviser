import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Role } from '../../admin/roles.enum';

@Entity('tb_user')
export class User {
  @PrimaryGeneratedColumn({ name: 'user_num' })
  userNum!: number;

  // 닉네임 전체 고유 — 회원가입·프로필수정 시 중복 거부, 소셜 가입은 충돌 시 숫자 접미사 자동 부여
  @Column({ length: 15, unique: true })
  name!: string;

  // 소셜 로그인 전용 계정은 이메일 없을 수 있어 nullable
  // unique: true — MySQL에서 NULL은 중복으로 취급하지 않으므로 소셜 계정 여러 개 허용
  @Column({ type: 'varchar', length: 100, nullable: true, unique: true })
  email!: string | null;

  // 소셜 로그인 전용 계정은 비밀번호 없음
  @Column({ type: 'varchar', length: 255, nullable: true })
  pw!: string | null;

  @Column({ name: 'profile_img', type: 'varchar', length: 255, nullable: true })
  profileImg!: string | null;

  // 이메일 인증 여부 — 이메일 회원가입 완료 시 true로 설정
  @Column({ name: 'is_verified', default: false })
  isVerified!: boolean;

  // 권한 — 관리자 승격은 API가 아닌 DB 직접 UPDATE로만 수행한다
  // RolesGuard가 요청마다 이 값을 조회하므로 권한 회수가 즉시 반영된다
  @Column({ type: 'enum', enum: Role, default: Role.User })
  role!: Role;

  // 정지 만료 시각 — NULL이면 정상. 미래 시각이면 로그인이 차단된다
  // 영구 정지는 먼 미래 날짜로 설정한다 (별도 플래그를 두지 않아 판정 로직이 하나로 유지됨)
  @Column({ name: 'suspended_until', type: 'datetime', nullable: true })
  suspendedUntil!: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
