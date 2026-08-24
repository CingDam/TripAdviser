import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../../user/entities/user.entity';
import { Community } from './community.entity';
import { Comment } from './comment.entity';
import { Review } from '../../review/entities/review.entity';

@Entity('tb_report')
// MySQL은 NULL을 중복으로 취급하지 않아 이 유니크 제약만으로는 중복 신고를 막지 못한다
// (community_num=5, comment_num=NULL, review_num=NULL 조합이 여러 번 삽입 가능)
// 실제 중복 차단은 서비스의 사전 findOne 검사가 담당하고, 이 인덱스는 조회 성능용이다
@Index('uq_report', ['reporter', 'community', 'comment', 'review'], {
  unique: true,
})
export class Report {
  @PrimaryGeneratedColumn({ name: 'report_num' })
  reportNum: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reporter_num' })
  reporter: User;

  // 게시글 신고 시 설정, 댓글 신고 시 null
  @ManyToOne(() => Community, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'community_num' })
  community: Community | null;

  // 댓글 신고 시 설정, 게시글 신고 시 null
  @ManyToOne(() => Comment, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'comment_num' })
  comment: Comment | null;

  // 리뷰 신고 시 설정, 그 외에는 null
  @ManyToOne(() => Review, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'review_num' })
  review: Review | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  reason: string | null;

  // 처리 여부 — 관리자가 처리한 신고는 목록에서 걸러낸다
  @Column({ name: 'is_handled', default: false })
  isHandled: boolean;

  // 처리 관리자 — 계정이 삭제돼도 신고 이력은 보존한다
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'handled_by' })
  handledBy: User | null;

  @Column({ name: 'handled_at', type: 'datetime', nullable: true })
  handledAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
