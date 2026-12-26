import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import {
  ContentReportReason,
  ContentReportStatus,
} from '../../domain/content-report';
import { WordEntity } from './word.entity';

@Entity('content_reports')
@Index('idx_content_reports_status_word', ['status', 'wordId'])
@Index('idx_content_reports_user_created', ['userId', 'createdAt'])
export class ContentReportEntity extends BaseEntity {
  @Column({ name: 'userId', type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ name: 'wordId', type: 'uuid' })
  wordId: string;

  @Column({ type: 'varchar', length: 20 })
  reason: ContentReportReason;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note: string | null;

  @Column({
    type: 'varchar',
    length: 15,
    default: ContentReportStatus.OPEN,
  })
  status: ContentReportStatus;

  @Column({ name: 'closedAt', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'closedBy', type: 'uuid', nullable: true })
  closedBy: string | null;

  @ManyToOne(() => WordEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wordId' })
  word: WordEntity;
}
