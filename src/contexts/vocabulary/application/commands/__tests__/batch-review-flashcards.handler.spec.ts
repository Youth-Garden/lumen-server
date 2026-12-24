import { Test, TestingModule } from '@nestjs/testing';
import { EventBus } from '@nestjs/cqrs';
import { BatchReviewFlashcardsHandler } from '../batch-review-flashcards.handler';
import { BatchReviewFlashcardsCommand } from '../batch-review-flashcards.command';
import { AppException } from '../../../../../shared/domain/exceptions';
import { VocabEx } from '../../../domain/exceptions/vocabulary.exception';
import { USER_PROGRESS_REPOSITORY } from '../../../domain/repositories/user-progress.repository.interface';
import { FLASHCARD_REPOSITORY } from '../../../domain/repositories/flashcard.repository.interface';

describe('BatchReviewFlashcardsHandler', () => {
  let handler: BatchReviewFlashcardsHandler;

  const mockFlashcardRepo = {
    findVisibleByIds: jest.fn(),
  };

  const mockProgressRepo = {
    findManyByUserAndFlashcards: jest.fn(),
    saveAll: jest.fn(),
  };

  const mockEventBus = {
    publishAll: jest.fn(),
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

  it('should save every card at once and publish one event per card', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(
      new Map([
        ['card-1', {}],
        ['card-2', {}],
      ]),
    );
    mockProgressRepo.findManyByUserAndFlashcards.mockResolvedValue(new Map());

    await handler.execute(command);

    expect(mockFlashcardRepo.findVisibleByIds).toHaveBeenCalledWith(
      ['card-1', 'card-2'],
      'user-123',
    );
    expect(mockProgressRepo.saveAll).toHaveBeenCalledTimes(1);
    expect(mockProgressRepo.saveAll).toHaveBeenCalledWith([
      expect.objectContaining({ flashcardId: 'card-1' }),
      expect.objectContaining({ flashcardId: 'card-2' }),
    ]);
    expect(mockEventBus.publishAll).toHaveBeenCalledWith([
      expect.objectContaining({ flashcardId: 'card-1' }),
      expect.objectContaining({ flashcardId: 'card-2' }),
    ]);
  });

  it('should save nothing when one card is missing or not visible', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(
      new Map([['card-1', {}]]),
    );
    mockProgressRepo.findManyByUserAndFlashcards.mockResolvedValue(new Map());

    await expect(handler.execute(command)).rejects.toThrow(
      new AppException(VocabEx.FlashcardNotFound),
    );
    expect(mockProgressRepo.saveAll).not.toHaveBeenCalled();
    expect(mockEventBus.publishAll).not.toHaveBeenCalled();
  });

  it('should publish nothing when saving fails', async () => {
    mockFlashcardRepo.findVisibleByIds.mockResolvedValue(
      new Map([
        ['card-1', {}],
        ['card-2', {}],
      ]),
    );
    mockProgressRepo.findManyByUserAndFlashcards.mockResolvedValue(new Map());
    mockProgressRepo.saveAll.mockRejectedValueOnce(new Error('db down'));

    await expect(handler.execute(command)).rejects.toThrow('db down');
    expect(mockEventBus.publishAll).not.toHaveBeenCalled();
  });
});
