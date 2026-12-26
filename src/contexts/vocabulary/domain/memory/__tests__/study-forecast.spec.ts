import {
  startOfDayInZone,
  toDayInZone,
} from '../../../../../shared/utils/date.util';
import { forecastReviews } from '../study-forecast';

const MINUTE = 60 * 1000;

function forecast(
  timeZone: string,
  now: string,
  words: Array<{ dueAt: string | Date | null; intervalDays?: number }>,
  nextDay: string,
) {
  return forecastReviews(
    words.map(({ dueAt, intervalDays = 4 }) => ({
      dueAt: dueAt ? new Date(dueAt) : null,
      intervalDays,
    })),
    { now: new Date(now), endOfDay: startOfDayInZone(nextDay, timeZone) },
    (time) => toDayInZone(time, timeZone),
  );
}
const countsOf = (days: ReturnType<typeof forecast>) =>
  days.map(({ dueCount }) => dueCount);

describe('forecastReviews', () => {
  it('should put overdue words on today and leave out words after 7 days', () => {
    const days = forecast(
      'UTC',
      '2026-12-28T10:00:00Z',
      [
        { dueAt: '2026-11-01T00:00:00Z' },
        { dueAt: '2026-12-28T23:00:00Z' },
        { dueAt: '2027-01-03T23:59:00Z' },
        { dueAt: '2027-01-04T00:00:00Z' },
        { dueAt: null },
      ],
      '2026-12-29',
    );

    expect(days).toEqual([
      { date: '2026-12-28', dueCount: 2 },
      { date: '2026-12-29', dueCount: 0 },
      { date: '2026-12-30', dueCount: 0 },
      { date: '2026-12-31', dueCount: 0 },
      { date: '2027-01-01', dueCount: 0 },
      { date: '2027-01-02', dueCount: 0 },
      { date: '2027-01-03', dueCount: 1 },
    ]);
  });

  it('should count 23:30 and 00:30 on their local days (AC-424)', () => {
    const days = forecast(
      'Asia/Ho_Chi_Minh',
      '2026-12-25T03:00:00Z',
      [
        { dueAt: '2026-12-26T16:30:00Z' },
        { dueAt: '2026-12-26T17:30:00Z' },
        { dueAt: '2026-12-25T16:30:00Z' },
      ],
      '2026-12-26',
    );

    expect(countsOf(days)).toEqual([1, 1, 1, 0, 0, 0, 0]);
  });

  it.each([
    ['23 hours', '2026-03-08', '2026-03-09', '2026-03-10'],
    ['25 hours', '2026-11-01', '2026-11-02', '2026-11-03'],
  ])('should follow a day of %s', (_, today, tomorrow, dayAfter) => {
    const zone = 'America/New_York';
    const startOf = (day: string) => startOfDayInZone(day, zone).getTime();

    const days = forecast(
      zone,
      new Date(startOf(today) + MINUTE).toISOString(),
      [
        { dueAt: new Date(startOf(tomorrow) - MINUTE) },
        { dueAt: new Date(startOf(tomorrow)) },
        { dueAt: new Date(startOf(dayAfter) - MINUTE) },
      ],
      tomorrow,
    );

    expect(days.slice(0, 3)).toEqual([
      { date: today, dueCount: 1 },
      { date: tomorrow, dueCount: 2 },
      { date: dayAfter, dueCount: 0 },
    ]);
  });

  it('should count a short learning step only once it is due, as the queue does', () => {
    const step = { intervalDays: 10 / 1440 };

    const days = forecast(
      'UTC',
      '2026-12-25T23:55:00Z',
      [
        { ...step, dueAt: '2026-12-25T23:50:00Z' },
        { ...step, dueAt: '2026-12-25T23:58:00Z' },
        { ...step, dueAt: '2026-12-26T00:05:00Z' },
      ],
      '2026-12-26',
    );

    expect(countsOf(days)).toEqual([1, 1, 0, 0, 0, 0, 0]);
  });
});
