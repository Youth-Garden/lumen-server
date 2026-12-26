import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { isCefrLevelEstimated } from '../../domain/types/word-source.type';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { AdminWordDetailResponseDto } from '../responses/admin-word.response.dto';
import { GetAdminWordQuery } from './get-admin-word.query';

@QueryHandler(GetAdminWordQuery)
export class GetAdminWordHandler implements IQueryHandler<
  GetAdminWordQuery,
  AdminWordDetailResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  async execute({
    wordId,
  }: GetAdminWordQuery): Promise<AdminWordDetailResponseDto> {
    const [word, folders] = await Promise.all([
      this.words.findById(wordId),
      this.words.findSystemFolders(wordId),
    ]);
    if (!word) throw new AppException(VocabEx.WordNotFound);
    return {
      ...word,
      isCefrEstimated: isCefrLevelEstimated(word.sources),
      definitions: word.definitions.map((definition) => ({
        ...definition,
        synonyms: definition.synonyms.map(({ term }) => term),
        antonyms: definition.antonyms.map(({ term }) => term),
      })),
      folders,
    };
  }
}
