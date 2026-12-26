import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('vocab_study_settings')
export class StudySettingsEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId: string;

  @Column({ type: 'int' })
  newPerDay: number;

  @Column({ type: 'int' })
  reviewsPerDay: number;
}
