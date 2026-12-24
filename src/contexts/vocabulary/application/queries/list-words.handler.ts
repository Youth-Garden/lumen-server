import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ListWordsQuery } from './list-words.query';
import { VOCABULARY_WORD_REPOSITORY } from '../../domain/repositories/vocabulary-word.repository.interface';
import type { IVocabularyWordRepository } from '../../domain/repositories/vocabulary-word.repository.interface';
import { VocabularyWordResponseDto } from '../responses/vocabulary-word.response.dto';
import {
  sortByOrderIndex,
  toWordDefinition,
} from '../responses/word-definition.response.dto';
import { WordListResponseDto } from '../responses/word-list.response.dto';

@QueryHandler(ListWordsQuery)
export class ListWordsHandler implements IQueryHandler<
  ListWordsQuery,
  WordListResponseDto
> {
  constructor(
    @Inject(VOCABULARY_WORD_REPOSITORY)
    private readonly repository: IVocabularyWordRepository,
  ) {}

  async execute(query: ListWordsQuery): Promise<WordListResponseDto> {
    const { items, total } = await this.repository.findAll({
      search: query.search,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      cefrLevel: query.cefrLevel,
      partOfSpeech: query.partOfSpeech,
      page: query.page,
      limit: query.limit,
    });

    const mappedItems = items.map(
      (word) =>
        new VocabularyWordResponseDto({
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
            relations: [],
          })),
        }),
    );

    return new WordListResponseDto(mappedItems, total, query.page, query.limit);
  }
}
