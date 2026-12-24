import { Test, TestingModule } from '@nestjs/testing';
import { EventBus } from '@nestjs/cqrs';
import { BatchReviewFlashcardsHandler } from '../batch-review-flashcards.handler';
import { BatchReviewFlashcardsCommand } from '../batch-review-flashcards.command';
import { AppException } from '../../../../../shared/domain/exceptions';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { USER_PROGRESS_REPOSITORY } from '../../../domain/repositories/user-progress.repository.interface';
import { UserProgress } from '../../../domain/aggregates/user-progress.aggregate';
import { FlashcardsReviewedEvent } from '../../../../../shared/domain/events/flashcards-reviewed.event';
import { FLASHCARD_REPOSITORY } from '../../../domain/repositories/flashcard.repository.interface';

describe('BatchReviewFlashcardsHandler', () => {
  let handler: BatchReviewFlashcardsHandler;

  const mockFlashcardRepo = {
    findVisibleByIds: jest.fn(),
  };

  const mockProgressRepo = {
    updateMany: jest.fn(),
  };

  const mockEventBus = {
    publish: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BatchReviewFlashcardsHandler,
        {
          provide: FLASHCARD_REPOSITORY,
          useValue: mockFlashcardRepo,
        },
        {
          provide: USER_PROGRESS_REPOSITORY,
          useValue: mockProgressRepo,
        },
        {
          provide: EventBus,
          useValue: mockEventBus,
        },
      ],
    }).compile();

    handler = module.get<BatchReviewFlashcardsHandler>(
      BatchReviewFlashcardsHandler,
    );
    jest.clearAllMocks();
  });

  const review = (flashcardId: string, isCorrect: boolean) => ({
    flashcardId,
    isCorrect,
  });
  const command = new BatchReviewFlashcardsCommand(
    [review('card-1', true), review('card-2', false)],
    'user-123',
  );

  const allVisible = new Map([
    ['card-1', {}],
    ['card-2', {}],
  ]);

  it('should review every card at once and publish one event', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(allVisible);
    const progresses = ['card-1', 'card-2'].map((id) =>
      UserProgress.create('user-123', id),
    );
    mockProgressRepo.updateMany.mockImplementation(
      (_userId, _ids, change: (progress: UserProgress) => void) => {
        progresses.forEach(change);
        return Promise.resolve();
      },
    );

    await handler.execute(command);

    expect(mockProgressRepo.updateMany).toHaveBeenCalledTimes(1);
    expect(progresses[0].learningStep).toBe(1);
    expect(progresses[1].learningStep).toBe(0);
    expect(progresses[1].nextReviewAt).not.toBeNull();
    expect(mockEventBus.publish).toHaveBeenCalledTimes(1);
    expect(mockEventBus.publish).toHaveBeenCalledWith(
      new FlashcardsReviewedEvent('user-123', ['card-1', 'card-2']),
    );
  });

  it('should leave reset cards out of the event', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(allVisible);
    const reset = { ...review('card-1', false), isResetToUnlearned: true };

    await handler.execute(
      new BatchReviewFlashcardsCommand(
        [reset, review('card-2', true)],
        'user-123',
      ),
    );
    expect(mockEventBus.publish).toHaveBeenCalledWith(
      new FlashcardsReviewedEvent('user-123', ['card-2']),
    );

    mockEventBus.publish.mockClear();
    await handler.execute(
      new BatchReviewFlashcardsCommand([reset], 'user-123'),
    );
    expect(mockEventBus.publish).not.toHaveBeenCalled();
  });

  it('should save nothing when one card is missing or not visible', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(
      new Map([['card-1', {}]]),
    );

    await expect(handler.execute(command)).rejects.toThrow(
      new AppException(VocabEx.FlashcardNotFound),
    );
    expect(mockProgressRepo.updateMany).not.toHaveBeenCalled();
    expect(mockEventBus.publish).not.toHaveBeenCalled();
  });

  it('should publish nothing when saving fails', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(
      new Map([
        ['card-1', {}],
        ['card-2', {}],
      ]),
    );
    mockProgressRepo.updateMany.mockRejectedValueOnce(new Error('db down'));

    await expect(handler.execute(command)).rejects.toThrow('db down');
    expect(mockEventBus.publish).not.toHaveBeenCalled();
  });
});
