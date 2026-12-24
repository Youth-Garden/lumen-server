import { AppException } from '../../../../../shared/domain/exceptions/app.exception';
import { LearningProfile } from '../../../domain/aggregates/learning-profile.aggregate';
import { ProgressEx } from '../../../domain/exceptions/progress.exception';
import { BuyStreakFreezeCommand } from '../buy-streak-freeze.command';
import { BuyStreakFreezeHandler } from '../buy-streak-freeze.handler';

describe('BuyStreakFreezeHandler', () => {
  const setup = (points: number, freezes: number) => {
    const profile = LearningProfile.reconstitute(
      'user-1',
      1,
      '2026-09-01',
      points,
      points,
      15,
      freezes,
    );
    const handler = new BuyStreakFreezeHandler({
      findByUserId: jest.fn(),
      recordActivities: jest.fn(),
      update: (_userId, change) =>
        Promise.resolve().then(() => change(profile)),
    });
    return {
      profile,
      buy: () => handler.execute(new BuyStreakFreezeCommand('user-1')),
    };
  };

  it('should take 500 XP and add one freeze', async () => {
    const { profile, buy } = setup(600, 4);

    await buy();

    expect([profile.points, profile.streakFreezes]).toEqual([100, 5]);
  });

  it('should reject the purchase without enough XP', async () => {
    const { profile, buy } = setup(499, 0);

    await expect(buy()).rejects.toThrow(
      new AppException(ProgressEx.InsufficientPoints),
    );
    expect([profile.points, profile.streakFreezes]).toEqual([499, 0]);
  });

  it('should reject the purchase and keep the XP at five freezes', async () => {
    const { profile, buy } = setup(5000, 5);

    await expect(buy()).rejects.toThrow(
      new AppException(ProgressEx.StreakFreezeLimitReached),
    );
    expect([profile.points, profile.streakFreezes]).toEqual([5000, 5]);
  });
});
