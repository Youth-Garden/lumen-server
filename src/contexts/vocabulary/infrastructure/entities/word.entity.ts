import { Column, Entity, Index, OneToMany } from 'typeorm';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { WordSources } from '../../domain/types/word-source.type';
import { BaseEntity } from '../../../../shared/infrastructure/database/base.entity';
import { DefinitionEntity } from './definition.entity';
import { FlashcardEntity } from './flashcard.entity';
import { WordRelationEntity } from './word-relation.entity';

@Entity('vocab_words')
@Index('idx_words_cefr', ['cefrLevel'])
@Index('uq_words_term_lower', { synchronize: false })
export class WordEntity extends BaseEntity {
  @Column()
  term: string;

  @Column({ type: 'jsonb', nullable: true })
  topic: I18nString | null;

  @Column({ type: 'varchar', nullable: true })
  topicImageUrl: string | null;

  @Column({ type: 'varchar', nullable: true })
  phonetic: string | null;

  @Column({ type: 'varchar', nullable: true })
  phoneticUs: string | null;

  @Column({ type: 'varchar', nullable: true })
  phoneticUk: string | null;

  @Column({ type: 'varchar', nullable: true })
  audioUrl: string | null;

  @Column({ type: 'varchar', nullable: true })
  audioUsUrl: string | null;

  @Column({ type: 'varchar', nullable: true })
  audioUkUrl: string | null;

  @Column({ type: 'varchar', nullable: true })
  cefrLevel: string | null;

  @Column({ type: 'varchar', nullable: true })
  imageUrl: string | null;

  @Column({ type: 'int', nullable: true })
  frequencyRank: number | null;

  @Column({ type: 'jsonb', nullable: true })
  sources: WordSources | null;

  @OneToMany(() => DefinitionEntity, (definition) => definition.word)
  definitions: DefinitionEntity[];

  @OneToMany(() => FlashcardEntity, (flashcard) => flashcard.word)
  flashcards: FlashcardEntity[];

  @OneToMany(() => WordRelationEntity, (relation) => relation.sourceWord)
  relations: WordRelationEntity[];
}
