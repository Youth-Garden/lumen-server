import { FlashcardsReviewedEvent } from '../../../../../shared/domain/events/flashcards-reviewed.event';
import { FlashcardsReviewedListener } from '../flashcards-reviewed.listener';

describe('FlashcardsReviewedListener', () => {
  const profileRepo = {
    findByUserId: jest.fn(),
    update: jest.fn(),
    recordActivities: jest.fn(),
  };
  const listener = new FlashcardsReviewedListener(profileRepo, {
    findTimeZone: () => Promise.resolve('Pacific/Kiritimati'),
  });

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers({ now: new Date('2026-09-01T10:00:00Z') });
  });

  afterEach(() => jest.useRealTimers());

  it('should record one activity with one XP for every card at once', async () => {
    await listener.handle(
      new FlashcardsReviewedEvent('user-123', ['card-1', 'card-2']),
    );

    const activity: unknown = expect.objectContaining({
      userId: 'user-123',
      type: 'flashcard_reviewed',
      xpEarned: 1,
      durationMinutes: 1,
      timestamp: new Date('2026-09-01T10:00:00Z'),
      localDate: '2026-09-02',
    });
    expect(profileRepo.recordActivities).toHaveBeenCalledTimes(1);
    expect(profileRepo.recordActivities).toHaveBeenCalledWith('user-123', [
      activity,
      activity,
    ]);
  });

  it('should report a storage failure', async () => {
    profileRepo.recordActivities.mockRejectedValue(new Error('db down'));

    await expect(
      listener.handle(new FlashcardsReviewedEvent('user-123', ['card-1'])),
    ).rejects.toThrow('db down');
  });
});
