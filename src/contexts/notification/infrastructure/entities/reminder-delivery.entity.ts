import { Column, Entity, Index, PrimaryColumn, Unique } from 'typeorm';

export type ReminderChannel = 'in_app' | 'email';
export type ReminderDeliveryStatus = 'pending' | 'sent' | 'failed';

@Entity('reminder_deliveries')
@Unique('uq_reminder_delivery_day', ['userId', 'channel', 'localDate'])
@Index('idx_reminder_deliveries_retry', ['status', 'lastAttemptAt'])
export class ReminderDeliveryEntity {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 10 })
  channel: ReminderChannel;

  @Column({ type: 'date' })
  localDate: string;

  @Column({ type: 'varchar', length: 10 })
  status: ReminderDeliveryStatus;

  @Column({ type: 'smallint', default: 0 })
  attemptCount: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastAttemptAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  sentAt: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;
}
