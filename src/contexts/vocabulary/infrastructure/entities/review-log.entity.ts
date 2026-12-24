import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { MemoryRating } from '../../domain/memory/memory-state';
import { WordEntity } from './word.entity';

export enum ReviewKind {
  INTRO = 'INTRO',
  EXERCISE = 'EXERCISE',
  SELF_RATING = 'SELF_RATING',
}

export enum ReviewStatus {
  ACTIVE = 'ACTIVE',
  UNDONE = 'UNDONE',
  RESET = 'RESET',
}

@Entity('vocab_review_logs')
@Index('idx_review_logs_user_word_time', ['userId', 'wordId', 'reviewedAt'])
@Index('idx_review_logs_user_date', ['userId', 'localDate'])
export class ReviewLogEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId: string;

  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'uuid' })
  wordId: string;

  @Column({ type: 'varchar', length: 12 })
  kind: ReviewKind;

  @Column({ type: 'jsonb' })
  evidence: Record<string, unknown>;

  @Column({ type: 'smallint' })
  rating: MemoryRating;

  @Column({ type: 'timestamptz' })
  reviewedAt: Date;

  @Column({ type: 'timestamptz' })
  receivedAt: Date;

  @Column({ type: 'date' })
  localDate: string;

  @Column({ type: 'varchar', length: 64 })
  timeZone: string;

  @Column({ type: 'jsonb', nullable: true })
  stateBefore: Record<string, unknown> | null;

  @Column({ type: 'jsonb' })
  stateAfter: Record<string, unknown>;

  @Column({ type: 'varchar', length: 10 })
  status: ReviewStatus;

  @Column({ type: 'varchar', length: 30 })
  configId: string;

  @ManyToOne(() => WordEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wordId' })
  word: WordEntity;
}
