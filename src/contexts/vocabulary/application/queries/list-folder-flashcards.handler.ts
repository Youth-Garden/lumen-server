import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ListFolderFlashcardsQuery } from './list-folder-flashcards.query';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { FOLDER_REPOSITORY } from '../../domain/repositories/folder.repository.interface';
import type { IFolderRepository } from '../../domain/repositories/folder.repository.interface';
import { VOCABULARY_QUERY_REPOSITORY } from '../ports/vocabulary-query.repository';
import type { IVocabularyQueryRepository } from '../ports/vocabulary-query.repository';
import { FolderFlashcardsResponseDto } from '../responses/folder.response.dto';

@QueryHandler(ListFolderFlashcardsQuery)
export class ListFolderFlashcardsHandler implements IQueryHandler<
  ListFolderFlashcardsQuery,
  FolderFlashcardsResponseDto
> {
  constructor(
    @Inject(VOCABULARY_QUERY_REPOSITORY)
    private readonly vocabularyQueryRepository: IVocabularyQueryRepository,
    @Inject(FOLDER_REPOSITORY)
    private readonly folderRepository: IFolderRepository,
  ) {}

  async execute(
    query: ListFolderFlashcardsQuery,
  ): Promise<FolderFlashcardsResponseDto> {
    const folder = await this.folderRepository.findById(query.folderId);
    if (!folder || !folder.isVisibleTo(query.userId)) {
      throw new AppException(VocabEx.FolderNotFound);
    }

    return this.vocabularyQueryRepository.findFlashcardsByFolderAndTopic(
      query.folderId,
      query.userId,
      query.topic,
      query.page,
      query.limit,
    );
  }
}
