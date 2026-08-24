import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';

// 관리자 행위 감사 로그 — 누가·언제·무엇을 했는지 추적한다
// 관리자가 남의 데이터를 삭제·정지시킬 수 있으므로 사고 시 추적 수단이 없으면 안 된다
@Entity('tb_admin_log')
export class AdminLog {
  @PrimaryGeneratedColumn({ name: 'log_num' })
  logNum!: number;

  // 관리자 계정이 삭제돼도 로그는 남아야 하므로 SET NULL
  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'admin_num' })
  admin!: User | null;

  // 수행한 액션 — "DELETE /api/admin/community/12" 형태
  @Column({ type: 'varchar', length: 100 })
  action!: string;

  // 대상 리소스 종류 — community, comment, user 등
  @Column({ name: 'target_type', type: 'varchar', length: 30, nullable: true })
  targetType!: string | null;

  @Column({ name: 'target_num', type: 'int', nullable: true })
  targetNum!: number | null;

  // 처리 사유 — 요청 body의 reason 필드에서 자동 수집
  @Column({ type: 'varchar', length: 255, nullable: true })
  reason!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
