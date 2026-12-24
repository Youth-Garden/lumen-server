import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { TranslationStatus } from '../../../../shared/constants/enums';
import type { ExampleAttribution } from '../../domain/types/word-source.type';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { DefinitionEntity } from './definition.entity';

@Entity('vocab_examples')
export class ExampleEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  definitionId: string;

  @Column({ type: 'jsonb', default: '{}' })
  @Index('idx_example_sentence_jsonb')
  sentence: I18nString;

  @Column({ type: 'int', default: 0 })
  orderIndex: number;

  @Column({ type: 'varchar', nullable: true })
  source: string | null;

  @Column({ type: 'varchar', nullable: true })
  @Index('idx_example_source_ref')
  sourceRef: string | null;

  @Column({ type: 'jsonb', nullable: true })
  attribution: ExampleAttribution | null;

  @Column({ type: 'varchar', nullable: true })
  translationStatus: TranslationStatus | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  reviewReason: string | null;

  @ManyToOne(() => DefinitionEntity, (definition) => definition.examples, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'definitionId' })
  definition: DefinitionEntity;
}
