import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import {
  MemoryRating,
  type MemoryState,
} from '../../domain/memory/memory-state';
import {
  type ReviewEvidence,
  ReviewKind,
  ReviewStatus,
} from '../../domain/memory/review';
import { WordEntity } from './word.entity';

type StoredMemoryState = Omit<MemoryState, 'dueAt' | 'lastReviewedAt'> & {
  dueAt: string | null;
  lastReviewedAt: string | null;
};

const toDate = (value: string | null) => (value ? new Date(value) : null);

const memoryStateTransformer = {
  to: (state: MemoryState | null) => state,
  from: (state: StoredMemoryState | null): MemoryState | null =>
    state && {
      ...state,
      dueAt: toDate(state.dueAt),
      lastReviewedAt: toDate(state.lastReviewedAt),
    },
};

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
  evidence: ReviewEvidence;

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

  @Column({
    type: 'jsonb',
    nullable: true,
    transformer: memoryStateTransformer,
  })
  stateBefore: MemoryState | null;

  @Column({ type: 'jsonb', transformer: memoryStateTransformer })
  stateAfter: MemoryState;

  @Column({ type: 'varchar', length: 10 })
  status: ReviewStatus;

  @Column({ type: 'varchar', length: 30 })
  configId: string;

  @ManyToOne(() => WordEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wordId' })
  word: WordEntity;
}
