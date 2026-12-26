import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { CefrLevel } from '../../domain/types/cefr-level';

@Entity('vocab_study_settings')
export class StudySettingsEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId: string;

  @Column({ type: 'int' })
  newPerDay: number;

  @Column({ type: 'int' })
  reviewsPerDay: number;

  @Column({ type: 'varchar', length: 2, nullable: true })
  level: CefrLevel | null;

  @Column({ name: 'currentFolderId', type: 'uuid', nullable: true })
  currentFolderId: string | null;

  @Column({ name: 'onboardedAt', type: 'timestamptz', nullable: true })
  onboardedAt: Date | null;
}
