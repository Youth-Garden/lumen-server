import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import {
  NEW_MEMORY_STATE,
  type StudyTime,
} from '../../domain/memory/memory-state';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import {
  type IStudyQueueRepository,
  STUDY_QUEUE_REPOSITORY,
} from '../ports/study-queue.repository';
import {
  type IVocabularyQueryRepository,
  VOCABULARY_QUERY_REPOSITORY,
} from '../ports/vocabulary-query.repository';
import {
  FrequentlyMissedWordDto,
  VocabularyOverviewResponseDto,
} from '../responses/vocabulary-overview.response.dto';
import { toWordMemory } from '../responses/word-memory.response.dto';
import { GetVocabularyOverviewQuery } from './get-vocabulary-overview.query';

const LEARNED_LEVELS = [1, 2, 3, 4, 5];
const MISSED_WORDS = 3;

@QueryHandler(GetVocabularyOverviewQuery)
export class GetVocabularyOverviewHandler implements IQueryHandler<
  GetVocabularyOverviewQuery,
  VocabularyOverviewResponseDto
> {
  constructor(
    @Inject(VOCABULARY_QUERY_REPOSITORY)
    private readonly queryRepo: IVocabularyQueryRepository,
    @Inject(STUDY_QUEUE_REPOSITORY)
    private readonly cardRepo: IStudyQueueRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
    @Inject(MemoryScheduler)
    private readonly scheduler: MemoryScheduler,
  ) {}

  async execute({
    userId,
  }: GetVocabularyOverviewQuery): Promise<VocabularyOverviewResponseDto> {
    const now = new Date();
    const calendar = await this.calendars.findByUserId(userId);
    const time = calendar.getStudyTime(now);
    const [counts, frequentlyMissedWords] = await Promise.all([
      this.queryRepo.countWordsByLevel(userId, time),
      this.findMissedWords(userId, time),
    ]);
    const memoryLevels = LEARNED_LEVELS.map((level) => ({
      level,
      count: counts.find((item) => item.level === level)?.words ?? 0,
    }));

    return {
      totalLearnedWords: memoryLevels.reduce(
        (sum, { count }) => sum + count,
        0,
      ),
      dueCount: counts.reduce((sum, { dueWords }) => sum + dueWords, 0),
      memoryLevels,
      frequentlyMissedWords,
    };
  }

  private async findMissedWords(
    userId: string,
    time: StudyTime,
  ): Promise<FrequentlyMissedWordDto[]> {
    const missed = await this.queryRepo.findMissedWords(userId, MISSED_WORDS);
    const wordIds = missed.map(({ wordId }) => wordId);
    const [cards, states] = await Promise.all([
      this.cardRepo.findCards({ userId }, wordIds),
      this.queryRepo.findMemoryStates(userId, wordIds),
    ]);

    return missed.flatMap(({ wordId, errors, reviews }) => {
      const card = cards.find((item) => item.wordId === wordId);
      if (!card) return [];
      const definition = card.definitions.at(0);
      return [
        {
          flashcardId: card.flashcardId,
          wordId,
          term: card.term,
          partOfSpeech: definition?.partOfSpeech ?? null,
          definition: definition?.definition ?? null,
          phonetic: card.phonetic,
          audioUrl: card.audioUrl,
          audioUsUrl: card.audioUsUrl,
          imageUrl: card.imageUrl,
          errorRate: Math.max(1, Math.round((errors * 100) / reviews)),
          memory: toWordMemory(
            this.scheduler,
            states.get(wordId) ?? NEW_MEMORY_STATE,
            time,
          ),
        },
      ];
    });
  }
}
