import { Inject } from '@nestjs/common';
import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { LEARNER_TIME_ZONE_REPOSITORY } from '../../../../shared/application/ports/learner-time-zone.repository';
import type { ILearnerTimeZoneRepository } from '../../../../shared/application/ports/learner-time-zone.repository';
import { DictationCompletedEvent } from '../../../../shared/domain/events/dictation-completed.event';
import { AppException, CommonEx } from '../../../../shared/domain/exceptions';
import { ErrorItem } from '../../../../shared/presentation/response/error-item';
import { i18nText, toDayInZone } from '../../../../shared/utils';
import {
  MINUTES_PER_ANSWERED_SENTENCE,
  XP_PER_CORRECT_SENTENCE,
} from '../../domain/constants/dictation.constants';
import { isBlankAnswer, scoreLesson } from '../../domain/dictation-scoring';
import { MaterialEx } from '../../domain/exceptions/material.exception';
import { DICTATION_REPOSITORY } from '../../domain/repositories/dictation.repository.interface';
import type { IDictationRepository } from '../../domain/repositories/dictation.repository.interface';
import { DictationResultResponseDto } from '../responses/dictation-result.response.dto';
import { SubmitDictationCommand } from './submit-dictation.command';

@CommandHandler(SubmitDictationCommand)
export class SubmitDictationHandler implements ICommandHandler<
  SubmitDictationCommand,
  DictationResultResponseDto
> {
  constructor(
    @Inject(DICTATION_REPOSITORY)
    private readonly dictationRepository: IDictationRepository,
    @Inject(LEARNER_TIME_ZONE_REPOSITORY)
    private readonly timeZoneRepository: ILearnerTimeZoneRepository,
    private readonly eventBus: EventBus,
  ) {}

  async execute({
    userId,
    materialId,
    answers,
  }: SubmitDictationCommand): Promise<DictationResultResponseDto> {
    if (answers.every(({ userInput }) => isBlankAnswer(userInput))) {
      throw new AppException({
        ...CommonEx.ValidationError,
        errors: [new ErrorItem('at least one answer needs a word', 'answers')],
      });
    }

    const lesson = await this.dictationRepository.findLesson(materialId);
    if (!lesson) throw new AppException(MaterialEx.MaterialNotFound);
    const sentenceIds = new Set(lesson.sentences.map(({ id }) => id));
    if (answers.some(({ transcriptId }) => !sentenceIds.has(transcriptId))) {
      throw new AppException(MaterialEx.TranscriptNotFound);
    }

    const result = scoreLesson(
      lesson.sentences,
      new Map(
        answers.map(({ transcriptId, userInput }) => [transcriptId, userInput]),
      ),
    );
    const completedAt = new Date();
    const day = toDayInZone(
      completedAt,
      await this.timeZoneRepository.findTimeZone(userId),
    );
    const { isRewarded, bestScore } =
      await this.dictationRepository.saveAttempt({
        userId,
        materialId: lesson.id,
        score: result.score,
        day,
      });

    const xpEarned = isRewarded
      ? result.correctCount * XP_PER_CORRECT_SENTENCE
      : 0;
    if (isRewarded) {
      this.eventBus.publish(
        new DictationCompletedEvent(
          userId,
          lesson.id,
          i18nText(lesson.title),
          xpEarned,
          result.answeredCount * MINUTES_PER_ANSWERED_SENTENCE,
          completedAt,
          day,
        ),
      );
    }

    return {
      materialId: lesson.id,
      score: result.score,
      bestScore,
      correctCount: result.correctCount,
      sentenceCount: lesson.sentences.length,
      xpEarned,
      alreadyRewardedToday: !isRewarded,
      results: result.sentences.map(
        ({ sentence, userInput, score, isCorrect, tokens }) => ({
          transcriptId: sentence.id,
          sequenceNumber: sentence.sequenceNumber,
          userInput,
          text: sentence.text,
          score,
          isCorrect,
          tokens,
        }),
      ),
    };
  }
}
