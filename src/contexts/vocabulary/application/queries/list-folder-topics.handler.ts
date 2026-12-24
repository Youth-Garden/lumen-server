import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ListFolderTopicsQuery } from './list-folder-topics.query';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { FOLDER_REPOSITORY } from '../../domain/repositories/folder.repository.interface';
import type { IFolderRepository } from '../../domain/repositories/folder.repository.interface';
import { VOCABULARY_QUERY_REPOSITORY } from '../ports/vocabulary-query.repository';
import type { IVocabularyQueryRepository } from '../ports/vocabulary-query.repository';
import { FolderTopicResponseDto } from '../responses/folder-topic.response.dto';

@QueryHandler(ListFolderTopicsQuery)
export class ListFolderTopicsHandler implements IQueryHandler<
  ListFolderTopicsQuery,
  FolderTopicResponseDto[]
> {
  constructor(
    @Inject(VOCABULARY_QUERY_REPOSITORY)
    private readonly vocabularyQueryRepository: IVocabularyQueryRepository,
    @Inject(FOLDER_REPOSITORY)
    private readonly folderRepository: IFolderRepository,
  ) {}

  async execute(
    query: ListFolderTopicsQuery,
  ): Promise<FolderTopicResponseDto[]> {
    const folder = await this.folderRepository.findById(query.folderId);
    if (!folder || !folder.isVisibleTo(query.userId)) {
      throw new AppException(VocabEx.FolderNotFound);
    }

    return this.vocabularyQueryRepository.findFolderTopics(
      query.folderId,
      query.userId,
    );
  }
}
