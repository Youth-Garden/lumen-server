import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { Entity, Column, OneToMany, Unique } from 'typeorm';
import { TranscriptEntity } from './transcript.entity';
import { MaterialLevel, MaterialType } from '../../domain/enums/material.enum';
import type { MaterialSources } from '../../domain/types/material-source.type';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { TranslationStatus } from '../../../vocabulary/domain/types/word-source.type';

@Entity('materials')
@Unique('uq_materials_slug', ['slug'])
export class MaterialEntity extends BaseEntity {
  /** Lessons without one are from an old version and stay hidden. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  slug: string | null;

  @Column({ type: 'jsonb', default: {} })
  title: I18nString;

  @Column({ type: 'jsonb', nullable: true })
  description: I18nString | null;

  @Column({ type: 'enum', enum: MaterialType })
  type: MaterialType;

  @Column({ type: 'varchar', length: 1024, nullable: true })
  mediaUrl: string | null;

  @Column({ type: 'varchar', length: 1024, nullable: true })
  thumbnailUrl: string | null;

  @Column({ type: 'enum', enum: MaterialLevel, nullable: true })
  level: MaterialLevel | null;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[] | null;

  @Column({ type: 'int', nullable: true, comment: 'Duration in seconds' })
  duration: number | null;

  @Column({ type: 'jsonb', nullable: true })
  sources: MaterialSources | null;

  @Column({ type: 'varchar', nullable: true })
  translationStatus: TranslationStatus | null;

  @Column({ type: 'int', default: 1 })
  version: number;

  @OneToMany(() => TranscriptEntity, (transcript) => transcript.material)
  transcripts: TranscriptEntity[];

  @Column({ type: 'int', default: 0 })
  viewCount: number;
}
