import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  MemoryScheduler,
  toMemoryCardId,
} from '../../domain/memory/memory-scheduler';
import { planStudyQueue } from '../../domain/memory/study-queue';
import { DEFAULT_STUDY_SETTINGS } from '../../domain/memory/study-settings';
import {
  FOLDER_REPOSITORY,
  type IFolderRepository,
} from '../../domain/repositories/folder.repository.interface';
import {
  type IStudySettingsRepository,
  STUDY_SETTINGS_REPOSITORY,
} from '../../domain/repositories/study-settings.repository.interface';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import {
  type IStudyPreferencesRepository,
  STUDY_PREFERENCES_REPOSITORY,
} from '../ports/study-preferences.repository';
import {
  type IStudyQueueRepository,
  STUDY_QUEUE_REPOSITORY,
  type StudyScope,
} from '../ports/study-queue.repository';
import { StudyQueueResponseDto } from '../responses/study-queue.response.dto';
import { toWordMemory } from '../responses/word-memory.response.dto';
import { GetStudyQueueQuery } from './get-study-queue.query';

@QueryHandler(GetStudyQueueQuery)
export class GetStudyQueueHandler implements IQueryHandler<
  GetStudyQueueQuery,
  StudyQueueResponseDto
> {
  constructor(
    @Inject(STUDY_QUEUE_REPOSITORY)
    private readonly queueRepo: IStudyQueueRepository,
    @Inject(STUDY_SETTINGS_REPOSITORY)
    private readonly settingsRepo: IStudySettingsRepository,
    @Inject(STUDY_PREFERENCES_REPOSITORY)
    private readonly preferencesRepo: IStudyPreferencesRepository,
    @Inject(FOLDER_REPOSITORY)
    private readonly folderRepo: IFolderRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
    @Inject(MemoryScheduler)
    private readonly scheduler: MemoryScheduler,
  ) {}

  async execute({
    scope,
    mode,
    limit,
    newLimit,
    ignoreDailyLimits,
  }: GetStudyQueueQuery): Promise<StudyQueueResponseDto> {
    await this.checkFolder(scope);
    const { userId } = scope;
    const now = new Date();
    const calendar = await this.calendars.findByUserId(userId);
    const time = calendar.getStudyTime(now);
    const [startedWords, studiedToday, settings, preferences] =
      await Promise.all([
        this.queueRepo.findStartedWords(scope),
        this.queueRepo.countStudied(userId, calendar.toLocalDate(now)),
        this.settingsRepo.findByUserId(userId),
        this.preferencesRepo.findByUserId(userId),
      ]);
    const newWordIds = await this.queueRepo.findNewWordIds(
      scope,
      preferences.level,
    );

    const { items, summary } = planStudyQueue({
      mode,
      limit,
      newLimit,
      ignoreDailyLimits,
      startedWords,
      newWordIds,
      studiedToday,
      settings: settings ?? DEFAULT_STUDY_SETTINGS,
      ...time,
      getRecallChance: (state) => this.scheduler.getRecallChance(state, now),
    });
    const cards = await this.queueRepo.findCards(
      scope,
      items.map(({ wordId }) => wordId),
    );
    const cardByWord = new Map(cards.map((card) => [card.wordId, card]));

    return {
      items: items.flatMap(({ wordId, state }) => {
        const card = cardByWord.get(wordId);
        if (!card) return [];
        return [
          {
            ...card,
            memory: toWordMemory(this.scheduler, state, time),
            nextIntervals: this.scheduler.getNextIntervals(
              toMemoryCardId(userId, wordId),
              state,
              now,
            ),
          },
        ];
      }),
      summary,
    };
  }

  private async checkFolder({ folderId, userId }: StudyScope): Promise<void> {
    if (!folderId) return;
    const folder = await this.folderRepo.findById(folderId);
    if (!folder?.isVisibleTo(userId)) {
      throw new AppException(VocabEx.FolderNotFound);
    }
  }
}
