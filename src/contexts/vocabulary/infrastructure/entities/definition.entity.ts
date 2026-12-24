import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { DefinitionPronunciation } from '../../domain/definition-pronunciation';
import type { TranslationStatus } from '../../domain/types/word-source.type';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { ExampleEntity } from './example.entity';
import { WordEntity } from './word.entity';
import { WordRelationEntity } from './word-relation.entity';

@Entity('vocab_definitions')
export class DefinitionEntity extends BaseEntity {
  @Column({ type: 'uuid' })
  wordId: string;

  @Column()
  partOfSpeech: string;

  @Column({ type: 'jsonb', default: '{}' })
  @Index('idx_definition_jsonb')
  definition: I18nString;

  @Column({ type: 'int', default: 0 })
  orderIndex: number;

  @Column({ type: 'varchar', nullable: true })
  source: string | null;

  @Column({ type: 'varchar', nullable: true })
  @Index('idx_definition_source_ref')
  sourceRef: string | null;

  @Column({ type: 'varchar', nullable: true })
  translationSource: string | null;

  @Column({ type: 'varchar', nullable: true })
  translationStatus: TranslationStatus | null;

  @Column({ type: 'jsonb', nullable: true })
  pronunciation: DefinitionPronunciation | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  reviewReason: string | null;

  @ManyToOne(() => WordEntity, (word) => word.definitions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'wordId' })
  word: WordEntity;

  @OneToMany(() => ExampleEntity, (example) => example.definition)
  examples: ExampleEntity[];

  @OneToMany(() => WordRelationEntity, (relation) => relation.definition)
  relations: WordRelationEntity[];
}
