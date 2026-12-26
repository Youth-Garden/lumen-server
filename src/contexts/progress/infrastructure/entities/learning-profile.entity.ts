import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { Column, Entity, Index } from 'typeorm';

@Entity('learning_profiles')
@Index('idx_learning_profiles_xp_earned', ['totalXpEarned'])
@Index('idx_learning_profiles_user_id', ['userId'], { unique: true })
export class LearningProfileEntity extends BaseEntity {
  @Column({ type: 'uuid', unique: true })
  userId: string;

  @Column({ type: 'int', default: 0 })
  streak: number;

  /** The learner's last active day, or a later day saved by a freeze. */
  @Column({ type: 'date', nullable: true })
  lastActivityDate: string | null;

  @Column({ type: 'int', default: 0 })
  totalPoints: number;

  @Column({ type: 'int', default: 0 })
  totalXpEarned: number;

  @Column({ type: 'int', default: 15 })
  dailyGoalMinutes: number;

  @Column({ type: 'simple-array', nullable: true })
  unlockedBadges: string[] | null;

  @Column({ type: 'int', default: 0 })
  streakFreezes: number;

  @Column({ type: 'simple-array', nullable: true })
  frozenDates: string[] | null;
}
