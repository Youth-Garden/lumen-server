import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { GetVocabularyWordByIdQuery } from './get-vocabulary-word-by-id.query';
import type { IVocabularyWordRepository } from '../../domain/repositories/vocabulary-word.repository.interface';
import { VOCABULARY_WORD_REPOSITORY } from '../../domain/repositories/vocabulary-word.repository.interface';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { VocabularyWordResponseDto } from '../../application/responses/vocabulary-word.response.dto';
import {
  sortByOrderIndex,
  toWordDefinition,
} from '../responses/word-definition.response.dto';

@QueryHandler(GetVocabularyWordByIdQuery)
export class GetVocabularyWordByIdHandler implements IQueryHandler<
  GetVocabularyWordByIdQuery,
  VocabularyWordResponseDto
> {
  constructor(
    @Inject(VOCABULARY_WORD_REPOSITORY)
    private readonly repository: IVocabularyWordRepository,
  ) {}

  async execute(
    query: GetVocabularyWordByIdQuery,
  ): Promise<VocabularyWordResponseDto> {
    const word = await this.repository.findById(query.id);
    if (!word) {
      throw new AppException(VocabEx.WordNotFound);
    }

    return new VocabularyWordResponseDto({
      id: word.id,
      term: word.term,
      phonetic: word.phonetic,
      phoneticUs: word.phoneticUs,
      phoneticUk: word.phoneticUk,
      audioUrl: word.audioUrl,
      audioUsUrl: word.audioUsUrl,
      audioUkUrl: word.audioUkUrl,
      cefrLevel: word.cefrLevel,
      imageUrl: word.imageUrl,
      cefrLevelEstimated: word.cefrLevelEstimated,
      definitions: sortByOrderIndex(word.definitions).map((def) => ({
        ...toWordDefinition(def),
        relations: (def.relations || []).map((rel) => ({
          id: rel.id,
          sourceWordId: rel.sourceWordId,
          definitionId: rel.definitionId,
          targetWordId: rel.targetWordId,
          targetTerm: rel.targetTerm,
          relationType: rel.relationType,
          displayOrder: rel.displayOrder,
        })),
      })),
      relations: (word.relations || []).map((rel) => ({
        id: rel.id,
        sourceWordId: rel.sourceWordId,
        definitionId: rel.definitionId,
        targetWordId: rel.targetWordId,
        targetTerm: rel.targetTerm,
        relationType: rel.relationType,
        displayOrder: rel.displayOrder,
      })),
    });
  }
}
