import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { MemoryStage } from '../../domain/memory/memory-state';
import { SchedulerConfigEntity } from './scheduler-config.entity';
import { WordEntity } from './word.entity';

export enum MemoryOrigin {
  REVIEW = 'REVIEW',
  LEGACY = 'LEGACY',
}

@Entity('vocab_memory_states')
@Index('idx_memory_states_user_due', ['userId', 'dueAt'])
export class MemoryStateEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId: string;

  @PrimaryColumn({ type: 'uuid' })
  wordId: string;

  @Column({ type: 'varchar', length: 12 })
  stage: MemoryStage;

  @Column({ type: 'double precision' })
  stability: number;

  @Column({ type: 'double precision' })
  stabilityFast: number;

  @Column({ type: 'double precision' })
  difficulty: number;

  @Column({ type: 'double precision' })
  intervalDays: number;

  @Column({ type: 'timestamptz', nullable: true })
  dueAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastReviewedAt: Date | null;

  @Column({ type: 'int' })
  learningStep: number;

  @Column({ type: 'int' })
  reps: number;

  @Column({ type: 'int' })
  lapses: number;

  @Column({ type: 'smallint' })
  level: number;

  @Column({ type: 'timestamptz', nullable: true })
  resetAt: Date | null;

  @Column({ type: 'varchar', length: 10 })
  origin: MemoryOrigin;

  @Column({ type: 'varchar', length: 30 })
  configId: string;

  @ManyToOne(() => WordEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wordId' })
  word: WordEntity;

  @ManyToOne(() => SchedulerConfigEntity)
  @JoinColumn({ name: 'configId' })
  config: SchedulerConfigEntity;
}
