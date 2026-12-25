import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { ListFolderFlashcardsQuery } from './list-folder-flashcards.query';
import { AppException } from '../../../../shared/domain/exceptions';
import { PaginatedResponseDto } from '../../../../shared/presentation/dtos/paginated-response.dto';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import { NEW_MEMORY_STATE } from '../../domain/memory/memory-state';
import { FOLDER_REPOSITORY } from '../../domain/repositories/folder.repository.interface';
import type { IFolderRepository } from '../../domain/repositories/folder.repository.interface';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import { VOCABULARY_QUERY_REPOSITORY } from '../ports/vocabulary-query.repository';
import type { IVocabularyQueryRepository } from '../ports/vocabulary-query.repository';
import { FolderFlashcardsResponseDto } from '../responses/folder.response.dto';
import { toWordMemory } from '../responses/word-memory.response.dto';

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
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
    @Inject(MemoryScheduler)
    private readonly scheduler: MemoryScheduler,
  ) {}

  async execute(
    query: ListFolderFlashcardsQuery,
  ): Promise<FolderFlashcardsResponseDto> {
    const folder = await this.folderRepository.findById(query.folderId);
    if (!folder || !folder.isVisibleTo(query.userId)) {
      throw new AppException(VocabEx.FolderNotFound);
    }

    const [calendar, { words, total }] = await Promise.all([
      this.calendars.findByUserId(query.userId),
      this.vocabularyQueryRepository.findFolderWords(
        query.folderId,
        query.topic,
        query.page,
        query.limit,
      ),
    ]);
    const states = await this.vocabularyQueryRepository.findMemoryStates(
      query.userId,
      words.map(({ wordId }) => wordId),
    );
    const time = calendar.getStudyTime(new Date());
    const items = words.map((word) => ({
      ...word,
      memory: toWordMemory(
        this.scheduler,
        states.get(word.wordId) ?? NEW_MEMORY_STATE,
        time,
      ),
    }));
    return new PaginatedResponseDto(items, total, query.page, query.limit);
  }
}
