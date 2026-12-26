import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { GetFolderByIdQuery } from './get-folder-by-id.query';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import { VOCABULARY_QUERY_REPOSITORY } from '../ports/vocabulary-query.repository';
import type { IVocabularyQueryRepository } from '../ports/vocabulary-query.repository';
import { FolderDetailResponseDto } from '../responses/folder.response.dto';

@QueryHandler(GetFolderByIdQuery)
export class GetFolderByIdHandler implements IQueryHandler<
  GetFolderByIdQuery,
  FolderDetailResponseDto
> {
  constructor(
    @Inject(VOCABULARY_QUERY_REPOSITORY)
    private readonly vocabularyQueryRepository: IVocabularyQueryRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
  ) {}

  async execute(query: GetFolderByIdQuery): Promise<FolderDetailResponseDto> {
    const calendar = await this.calendars.findByUserId(query.userId);
    const folder = await this.vocabularyQueryRepository.findFolderByIdAndUserId(
      query.id,
      query.userId,
      calendar.getStudyTime(new Date()),
    );

    if (!folder) {
      throw new AppException(VocabEx.FolderNotFound);
    }

    return folder;
  }
}
