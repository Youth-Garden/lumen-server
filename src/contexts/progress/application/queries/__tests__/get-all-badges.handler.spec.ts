import { LearningProfile } from '../../../domain/aggregates/learning-profile.aggregate';
import { BADGE_RULES } from '../../../domain/constants/badge.constants';
import { GetAllBadgesHandler } from '../get-all-badges.handler';
import { GetAllBadgesQuery } from '../get-all-badges.query';

describe('GetAllBadgesHandler', () => {
  const profileRepo = {
    findByUserId: jest.fn(),
    update: jest.fn(),
    recordActivities: jest.fn(),
  };
  const badge = (code: string) => ({
    code,
    name: { en: code },
    description: { en: code },
    icon: 'star',
  });
  const codes = BADGE_RULES.map((rule) => rule.code);
  const badgeRepo = {
    findAll: () =>
      Promise.resolve(['GRAMMAR_MASTER', ...codes].reverse().map(badge)),
  };
  const run = async () =>
    new GetAllBadgesHandler(badgeRepo, profileRepo, {
      findTimeZone: () => Promise.resolve('Asia/Ho_Chi_Minh'),
    }).execute(new GetAllBadgesQuery('user-1'));

  beforeEach(() => jest.resetAllMocks());

  it('should show every badge as locked for a user without a profile', async () => {
    profileRepo.findByUserId.mockResolvedValue(null);

    const result = await run();

    expect(result.map((item) => item.code)).toEqual(codes);
    expect(result.every((item) => !item.unlocked)).toBe(true);
    expect(result.every((item) => item.progress.current === 0)).toBe(true);
    expect(profileRepo.update).not.toHaveBeenCalled();
  });

  it('should use earned XP and keep badges of a lost streak', async () => {
    const profile = LearningProfile.reconstitute(
      'user-1',
      0,
      null,
      500,
      1000,
      15,
      0,
    );
    profile.restoreBadges(['STREAK_3_DAYS']);
    profileRepo.findByUserId.mockResolvedValue(profile);

    const byCode = new Map((await run()).map((item) => [item.code, item]));

    expect(byCode.get('XP_1000')).toMatchObject({
      unlocked: true,
      progress: { metric: 'XP', current: 1000, target: 1000 },
    });
    expect(byCode.get('XP_5000')).toMatchObject({
      unlocked: false,
      progress: { current: 1000, target: 5000 },
    });
    expect(byCode.get('STREAK_3_DAYS')).toMatchObject({
      unlocked: true,
      progress: { metric: 'STREAK', current: 3, target: 3 },
    });
    expect(byCode.get('STREAK_7_DAYS')).toMatchObject({
      unlocked: false,
      progress: { current: 0, target: 7 },
    });
  });
});
