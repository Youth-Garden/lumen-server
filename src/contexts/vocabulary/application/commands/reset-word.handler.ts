import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { MemoryScheduler } from '../../domain/memory/memory-scheduler';
import {
  type IWordMemoryRepository,
  WORD_MEMORY_REPOSITORY,
} from '../../domain/repositories/word-memory.repository.interface';
import {
  type ILearnerCalendars,
  LEARNER_CALENDARS,
} from '../ports/learner-calendar';
import { ResetWordResponseDto } from '../responses/study-review.response.dto';
import { toWordMemory } from '../responses/word-memory.response.dto';
import { ResetWordCommand } from './reset-word.command';

@CommandHandler(ResetWordCommand)
export class ResetWordHandler implements ICommandHandler<
  ResetWordCommand,
  ResetWordResponseDto
> {
  constructor(
    @Inject(WORD_MEMORY_REPOSITORY)
    private readonly memoryRepo: IWordMemoryRepository,
    @Inject(LEARNER_CALENDARS)
    private readonly calendars: ILearnerCalendars,
    @Inject(MemoryScheduler)
    private readonly scheduler: MemoryScheduler,
  ) {}

  async execute({
    userId,
    wordId,
  }: ResetWordCommand): Promise<ResetWordResponseDto> {
    const calendar = await this.calendars.findByUserId(userId);
    return this.memoryRepo.change(
      userId,
      { wordIds: [wordId] },
      ({ visible }) => {
        const word = visible.get(wordId);
        if (!word) throw new AppException(VocabEx.WordNotFound);
        const now = new Date();
        word.reset(now);
        return {
          wordId,
          memory: toWordMemory(
            this.scheduler,
            word.state,
            calendar.getStudyTime(now),
          ),
        };
      },
    );
  }
}
