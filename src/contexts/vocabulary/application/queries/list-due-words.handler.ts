import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ListDueWordsQuery } from './list-due-words.query';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { FOLDER_REPOSITORY } from '../../domain/repositories/folder.repository.interface';
import type { IFolderRepository } from '../../domain/repositories/folder.repository.interface';
import { VOCABULARY_QUERY_REPOSITORY } from '../ports/vocabulary-query.repository';
import type { IVocabularyQueryRepository } from '../ports/vocabulary-query.repository';
import { DueWordResponseDto } from '../responses/due-word.response.dto';

@QueryHandler(ListDueWordsQuery)
export class ListDueWordsHandler implements IQueryHandler<
  ListDueWordsQuery,
  DueWordResponseDto[]
> {
  constructor(
    @Inject(VOCABULARY_QUERY_REPOSITORY)
    private readonly vocabularyQueryRepository: IVocabularyQueryRepository,
    @Inject(FOLDER_REPOSITORY)
    private readonly folderRepository: IFolderRepository,
  ) {}

  async execute(query: ListDueWordsQuery): Promise<DueWordResponseDto[]> {
    if (query.folderId) {
      const folder = await this.folderRepository.findById(query.folderId);
      if (!folder || !folder.isVisibleTo(query.userId)) {
        throw new AppException(VocabEx.FolderNotFound);
      }
    }

    return this.vocabularyQueryRepository.findDueWords(
      query.userId,
      query.folderId,
      query.page,
      query.limit,
      query.includeNew,
      query.topic,
    );
  }
}
