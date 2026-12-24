import { startOfDay, startOfWeek, toLocalDateString } from '../date.util';

describe('date utils', () => {
  it('should format the local day just after midnight', () => {
    expect(toLocalDateString(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  });

  it('should return local midnight', () => {
    expect(startOfDay(new Date(2026, 0, 5, 23, 59))).toEqual(
      new Date(2026, 0, 5),
    );
  });

  it.each([
    ['Monday 0:00', new Date(2026, 11, 21), new Date(2026, 11, 21)],
    ['Sunday 23:59', new Date(2026, 11, 20, 23, 59), new Date(2026, 11, 14)],
    ['the first days of a year', new Date(2026, 0, 1), new Date(2025, 11, 29)],
  ])('should start the week on Monday for %s', (_label, date, monday) => {
    expect(startOfWeek(date)).toEqual(monday);
  });
});
