import { WordsStudiedEvent } from '../../../../../shared/domain/events/words-studied.event';
import { WordsStudiedListener } from '../words-studied.listener';

describe('WordsStudiedListener', () => {
  const profileRepo = {
    findByUserId: jest.fn(),
    update: jest.fn(),
    recordActivities: jest.fn(),
  };
  const listener = new WordsStudiedListener(profileRepo);
  const studied = [
    {
      wordId: 'word-1',
      studiedAt: new Date('2026-09-01T16:59:00Z'),
      localDate: '2026-09-01',
    },
    {
      wordId: 'word-1',
      studiedAt: new Date('2026-09-01T17:01:00Z'),
      localDate: '2026-09-02',
    },
  ];

  beforeEach(() => jest.resetAllMocks());

  it('should record one XP and one minute per word on the day it was studied', async () => {
    await listener.handle(new WordsStudiedEvent('user-123', studied));

    expect(profileRepo.recordActivities).toHaveBeenCalledTimes(1);
    expect(profileRepo.recordActivities).toHaveBeenCalledWith(
      'user-123',
      studied.map(({ studiedAt, localDate }): unknown =>
        expect.objectContaining({
          userId: 'user-123',
          type: 'flashcard_reviewed',
          xpEarned: 1,
          durationMinutes: 1,
          timestamp: studiedAt,
          localDate,
        }),
      ),
    );
  });

  it('should report a storage failure', async () => {
    profileRepo.recordActivities.mockRejectedValue(new Error('db down'));

    await expect(
      listener.handle(new WordsStudiedEvent('user-123', studied)),
    ).rejects.toThrow('db down');
  });
});
