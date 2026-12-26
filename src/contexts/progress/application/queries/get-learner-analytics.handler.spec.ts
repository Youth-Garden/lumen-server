import { DataSource } from 'typeorm';
import {
  GetLearnerAnalyticsHandler,
  maskPeopleCount,
} from './get-learner-analytics.handler';
import { GetLearnerAnalyticsQuery } from './get-learner-analytics.query';

describe('GetLearnerAnalyticsHandler (ADM-BE-09, AC-338)', () => {
  afterEach(() => jest.useRealTimers());

  it('should hide counts of 1 to 4 as small and expose 0 and 5+', () => {
    expect(maskPeopleCount(0)).toEqual({ value: 0, isSmall: false });
    expect(maskPeopleCount(1)).toEqual({ value: null, isSmall: true });
    expect(maskPeopleCount(4)).toEqual({ value: null, isSmall: true });
    expect(maskPeopleCount(5)).toEqual({ value: 5, isSmall: false });
  });

  it('should return every day in the period including empty days and mask 1-4 totals', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-25T10:00:00Z') });
    const query = jest
      .fn()
      .mockResolvedValueOnce([
        // 3 new learners on 2026-12-25 (current, small)
        { createdAt: new Date('2026-12-25T02:00:00Z') },
        { createdAt: new Date('2026-12-25T03:00:00Z') },
        { createdAt: new Date('2026-12-25T04:00:00Z') },
        // 5 new learners on 2026-12-15 (previous window, not small)
        { createdAt: new Date('2026-12-15T02:00:00Z') },
        { createdAt: new Date('2026-12-15T03:00:00Z') },
        { createdAt: new Date('2026-12-15T04:00:00Z') },
        { createdAt: new Date('2026-12-15T05:00:00Z') },
        { createdAt: new Date('2026-12-15T06:00:00Z') },
      ])
      .mockResolvedValueOnce([
        {
          day: '2026-12-25',
          activeLearners: 6,
          wordsStarted: 12,
          wordsReviewed: 40,
        },
      ])
      .mockResolvedValueOnce([
        { activeLearners: 6, wordsStarted: 12, wordsReviewed: 40 },
      ])
      .mockResolvedValueOnce([
        { activeLearners: 2, wordsStarted: 4, wordsReviewed: 10 },
      ]);

    const handler = new GetLearnerAnalyticsHandler({
      query,
    } as unknown as DataSource);

    const result = await handler.execute(new GetLearnerAnalyticsQuery(7));

    expect(result.daily).toHaveLength(7);
    expect(result.daily[0]).toEqual({
      date: '2026-12-19',
      newLearners: { value: 0, isSmall: false },
      activeLearners: { value: 0, isSmall: false },
      wordsStarted: 0,
      wordsReviewed: 0,
    });
    expect(result.daily[6]).toEqual({
      date: '2026-12-25',
      newLearners: { value: null, isSmall: true },
      activeLearners: { value: 6, isSmall: false },
      wordsStarted: 12,
      wordsReviewed: 40,
    });
    expect(result.totals).toEqual({
      newLearners: { value: null, isSmall: true },
      activeLearners: { value: 6, isSmall: false },
      wordsStarted: 12,
      wordsReviewed: 40,
    });
    expect(result.previousTotals).toEqual({
      newLearners: { value: 5, isSmall: false },
      activeLearners: { value: null, isSmall: true },
      wordsStarted: 4,
      wordsReviewed: 10,
    });
  });
});
