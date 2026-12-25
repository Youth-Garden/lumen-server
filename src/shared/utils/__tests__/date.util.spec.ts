import {
  addDays,
  daysBetween,
  startOfDayInZone,
  startOfServerWeek,
  toDayInZone,
} from '../date.util';

const HOUR_MS = 3_600_000;

describe('date utils', () => {
  it.each([
    ['Monday 0:00', new Date(2026, 11, 21), new Date(2026, 11, 21)],
    ['Sunday 23:59', new Date(2026, 11, 20, 23, 59), new Date(2026, 11, 14)],
    ['the first days of a year', new Date(2026, 0, 1), new Date(2025, 11, 29)],
  ])(
    'should start the server week on Monday for %s',
    (_label, date, monday) => {
      expect(startOfServerWeek(date)).toEqual(monday);
    },
  );

  it('should put 23:59 and 00:01 of the learner on two days', () => {
    const timeZone = 'Asia/Ho_Chi_Minh';

    expect(toDayInZone(new Date('2026-09-01T16:59:00Z'), timeZone)).toBe(
      '2026-09-01',
    );
    expect(toDayInZone(new Date('2026-09-01T17:01:00Z'), timeZone)).toBe(
      '2026-09-02',
    );
  });

  it.each([
    ['America/New_York', '2026-03-08', '2026-03-08T05:00:00.000Z', 23],
    ['America/New_York', '2026-11-01', '2026-11-01T04:00:00.000Z', 25],
    ['Africa/Cairo', '2026-04-24', '2026-04-23T22:00:00.000Z', 23],
    ['Asia/Ho_Chi_Minh', '2026-09-01', '2026-08-31T17:00:00.000Z', 24],
    ['Pacific/Kiritimati', '2026-09-01', '2026-08-31T10:00:00.000Z', 24],
    ['Pacific/Pago_Pago', '2026-09-01', '2026-09-01T11:00:00.000Z', 24],
  ])(
    'should find the start and length of a day in %s on %s',
    (timeZone, day, start, hours) => {
      const startsAt = startOfDayInZone(day, timeZone);
      const endsAt = startOfDayInZone(addDays(day, 1), timeZone);

      expect(startsAt.toISOString()).toBe(start);
      expect((endsAt.getTime() - startsAt.getTime()) / HOUR_MS).toBe(hours);
      expect(toDayInZone(startsAt, timeZone)).toBe(day);
      expect(toDayInZone(new Date(startsAt.getTime() - 1), timeZone)).toBe(
        addDays(day, -1),
      );
      expect(toDayInZone(new Date(endsAt.getTime() - 1), timeZone)).toBe(day);
    },
  );

  it('should count calendar days across months and leap days', () => {
    expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2026-09-02', '2026-09-01')).toBe(-1);
  });

  it('should classify a moment that is Monday for the learner and Sunday on the server (AC-511)', () => {
    const serverMonday = startOfServerWeek(new Date('2026-09-09T12:00:00Z'));
    const moment = new Date(serverMonday.getTime() - 60_000);

    expect(toDayInZone(moment, 'Pacific/Kiritimati')).toBe('2026-09-07');
    expect(moment.getTime()).toBeLessThan(serverMonday.getTime());
    expect(startOfServerWeek(moment).getTime()).toBeLessThan(
      serverMonday.getTime(),
    );
  });
});
