import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('vocab_scheduler_configs')
export class SchedulerConfigEntity {
  @PrimaryColumn({ type: 'varchar', length: 30 })
  id: string;

  @Column({ type: 'varchar', length: 20 })
  libraryVersion: string;

  @Column({ type: 'jsonb' })
  settings: Record<string, unknown>;
}
