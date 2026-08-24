import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Community } from './community.entity';

@Entity('tb_comment')
export class Comment {
  @PrimaryGeneratedColumn({ name: 'comment_num' })
  commentNum: number;

  @ManyToOne(() => Community, (c) => c.comments, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'community_num' })
  community: Community;

  @ManyToOne(() => User, { onDelete: 'CASCADE', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'user_num' })
  user: User;

  // NULL이면 최상위 댓글, 값이 있으면 대댓글
  @ManyToOne(() => Comment, (c) => c.replies, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'parent_comment_num' })
  parent: Comment | null;

  @OneToMany(() => Comment, (c) => c.parent)
  replies: Comment[];

  @Column({ type: 'text' })
  content: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // 소프트 삭제 — 관리자 신고 처리 시 물리 삭제하지 않고 가린다 (오판 시 복구 가능)
  // TypeORM이 조회에서 자동 제외하므로 기존 find 쿼리는 수정이 필요 없다
  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date | null;
}
