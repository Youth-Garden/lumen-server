import { Test, TestingModule } from '@nestjs/testing';
import { EventBus } from '@nestjs/cqrs';
import { ReviewFlashcardHandler } from '../review-flashcard.handler';
import { ReviewFlashcardCommand } from '../review-flashcard.command';
import { USER_PROGRESS_REPOSITORY } from '../../../domain/repositories/user-progress.repository.interface';
import { FLASHCARD_REPOSITORY } from '../../../domain/repositories/flashcard.repository.interface';
import { UserProgress } from '../../../domain/aggregates/user-progress.aggregate';
import { FlashcardsReviewedEvent } from '../../../../../shared/domain/events/flashcards-reviewed.event';
import { AppException } from '../../../../../shared/domain/exceptions';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';

describe('ReviewFlashcardHandler', () => {
  let handler: ReviewFlashcardHandler;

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
        ReviewFlashcardHandler,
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

    handler = module.get<ReviewFlashcardHandler>(ReviewFlashcardHandler);
    jest.clearAllMocks();
  });

  it('should throw FlashcardNotFound exception when flashcard does not exist', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(new Map());

    const command = new ReviewFlashcardCommand(
      'card-invalid',
      true,
      false,
      false,
      false,
      'user-123',
    );

    await expect(handler.execute(command)).rejects.toThrow(
      new AppException(VocabEx.FlashcardNotFound),
    );
  });

  const reviewWith = async (progress: UserProgress, isReset: boolean) => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(
      new Map([['card-1', { id: 'card-1' }]]),
    );
    mockProgressRepo.updateMany.mockImplementation(
      (_userId, _ids, change: (item: UserProgress) => void) =>
        Promise.resolve(change(progress)),
    );
    await handler.execute(
      new ReviewFlashcardCommand(
        'card-1',
        !isReset,
        false,
        false,
        isReset,
        'user-123',
      ),
    );
  };

  it('should apply a correct review and publish the event', async () => {
    const progress = UserProgress.create('user-123', 'card-1');

    await reviewWith(progress, false);

    expect(progress.learningStep).toBe(1);
    expect(mockEventBus.publish).toHaveBeenCalledWith(
      new FlashcardsReviewedEvent('user-123', ['card-1']),
    );
  });

  it('should reset progress without publishing an event', async () => {
    const progress = UserProgress.restore(
      'prog-1',
      'user-123',
      'card-1',
      80,
      4,
      false,
      0,
      2,
      7,
      new Date(),
      new Date(),
    );

    await reviewWith(progress, true);

    expect([progress.level, progress.masteryScore]).toEqual([0, 0]);
    expect(mockEventBus.publish).not.toHaveBeenCalled();
  });
});
