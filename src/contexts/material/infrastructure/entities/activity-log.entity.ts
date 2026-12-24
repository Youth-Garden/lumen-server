import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { Entity, Column, CreateDateColumn, Unique } from 'typeorm';
import { ActivityType } from '../../domain/enums/material.enum';

@Entity('activity_logs')
@Unique('uq_activity_logs_reward', ['userId', 'materialId', 'rewardedOn'])
export class ActivityLogEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'uuid' })
  materialId: string;

  @Column({ type: 'enum', enum: ActivityType })
  activityType: ActivityType;

  @Column({
    type: 'float',
    nullable: true,
    comment: 'Score or accuracy percentage',
  })
  score?: number;

  /** The learner's day that got XP, null for later attempts that day. */
  @Column({ type: 'date', nullable: true })
  rewardedOn: string | null;

  @CreateDateColumn()
  completedAt: Date;
}
