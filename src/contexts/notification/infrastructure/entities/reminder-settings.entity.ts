import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('reminder_settings')
export class ReminderSettingsEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId: string;

  @Column({ type: 'boolean', default: false })
  inAppEnabled: boolean;

  @Column({ type: 'boolean', default: false })
  emailEnabled: boolean;

  @Column({ type: 'varchar', length: 5, default: '20:00' })
  localTime: string;

  @Column({ type: 'smallint', array: true, default: '{}' })
  weekdays: number[];

  @Column({ type: 'varchar', length: 64, nullable: true })
  unsubscribeTokenHash: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updatedAt: Date;
}
