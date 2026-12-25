import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { FlashcardEntity } from './flashcard.entity';

/** The progress kept before the memory states. Only the conversion uses it. */
@Entity('vocab_user_progress')
@Index('idx_user_progress_due', ['userId', 'nextReviewAt'])
@Index('idx_user_progress_user_flashcard', ['userId', 'flashcardId'], {
  unique: true,
})
@Index('idx_user_progress_missed', ['userId', 'masteryScore'])
export class UserProgressEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  flashcardId: string;

  @Column({ type: 'float', default: 0 })
  masteryScore: number;

  @Column({ type: 'int', default: 0 })
  level: number;

  @Column({ type: 'int', default: 0 })
  learningStep: number;

  @Column({ type: 'int', default: 0 })
  reviewCountAtCurrentLevel: number;

  @Column({ type: 'float', default: 0 })
  intervalDays: number;

  @Column({ type: 'timestamp', nullable: true })
  nextReviewAt: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  lastReviewedAt: Date | null;

  @ManyToOne(() => FlashcardEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'flashcardId' })
  flashcard: FlashcardEntity;
}
