import { Expose, Type } from 'class-transformer';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import { WordDefinitionResponseDto } from './word-definition.response.dto';
import { WordRelationResponseDto } from './word-relation.response.dto';

export class VocabularyDefinitionResponseDto extends WordDefinitionResponseDto {
  @Expose()
  @Type(() => WordRelationResponseDto)
  relations: WordRelationResponseDto[];
}

export class VocabularyWordResponseDto {
  @Expose()
  id: string;

  @Expose()
  term: string;

  @Expose()
  topic: I18nString | null;

  @Expose()
  topicImageUrl: string | null;

  @Expose()
  phonetic: string | null;

  @Expose()
  phoneticUs: string | null;

  @Expose()
  phoneticUk: string | null;

  @Expose()
  audioUrl: string | null;

  @Expose()
  audioUsUrl: string | null;

  @Expose()
  audioUkUrl: string | null;

  @Expose()
  cefrLevel: string | null;

  @Expose()
  cefrLevelEstimated: boolean;

  @Expose()
  imageUrl: string | null;

  @Expose()
  @Type(() => VocabularyDefinitionResponseDto)
  definitions: VocabularyDefinitionResponseDto[];

  @Expose()
  @Type(() => WordRelationResponseDto)
  relations: WordRelationResponseDto[] = [];

  constructor(partial: Partial<VocabularyWordResponseDto>) {
    Object.assign(this, partial);
  }
}
