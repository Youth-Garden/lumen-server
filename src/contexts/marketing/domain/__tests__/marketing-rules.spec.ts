import {
  assertBilingualText,
  assertDateRange,
  assertValidLearnerPath,
  assertValidScheduleTime,
  isValidLearnerPath,
  maskMarketingCount,
} from '../marketing-rules';

describe('marketing rules (ADM-BE-08)', () => {
  it('should hide counts of 1 to 4 as small and expose 0 and 5+ (AC-328)', () => {
    expect(maskMarketingCount(0)).toEqual({ value: 0, isSmall: false });
    expect(maskMarketingCount(1)).toEqual({ value: null, isSmall: true });
    expect(maskMarketingCount(4)).toEqual({ value: null, isSmall: true });
    expect(maskMarketingCount(5)).toEqual({ value: 5, isSmall: false });
  });

  it.each(['https://evil.test', '//evil.test', '/\\evil.test', 'study', ''])(
    'should reject unsafe learner path "%s" (AC-329)',
    (unsafe) => {
      expect(isValidLearnerPath(unsafe)).toBe(false);
      expect(() => assertValidLearnerPath(unsafe, 'ctaPath')).toThrow();
    },
  );

  it('should accept safe internal learner paths (AC-329)', () => {
    expect(assertValidLearnerPath('/study', 'ctaPath')).toBe('/study');
    expect(assertValidLearnerPath('/vocabulary/topics/food', 'ctaPath')).toBe(
      '/vocabulary/topics/food',
    );
  });

  it('should require endsAt after startsAt', () => {
    const start = new Date('2026-12-26T00:00:00Z');
    expect(() =>
      assertDateRange(start, new Date('2026-12-26T00:00:00Z')),
    ).toThrow();
    expect(() =>
      assertDateRange(start, new Date('2026-12-27T00:00:00Z')),
    ).not.toThrow();
  });

  it('should require scheduledAt between 1 minute and 90 days ahead', () => {
    const now = new Date('2026-12-26T00:00:00Z');
    expect(() =>
      assertValidScheduleTime(new Date(now.getTime() + 30_000), now),
    ).toThrow();
    expect(() =>
      assertValidScheduleTime(
        new Date(now.getTime() + 91 * 24 * 60 * 60 * 1000),
        now,
      ),
    ).toThrow();
    expect(() =>
      assertValidScheduleTime(new Date(now.getTime() + 120_000), now),
    ).not.toThrow();
  });

  it('should require both en and vi within length limits', () => {
    expect(
      assertBilingualText({ en: ' Hello ', vi: ' Xin chào ' }, 'title', 80),
    ).toEqual({ en: 'Hello', vi: 'Xin chào' });
    expect(() =>
      assertBilingualText({ en: 'Only English', vi: '   ' }, 'title', 80),
    ).toThrow();
  });
});
