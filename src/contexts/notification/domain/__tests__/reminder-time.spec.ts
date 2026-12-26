import { isReminderTimeReached } from '../reminder-time';

describe('reminder time', () => {
  it('uses weekday and time in the learner timezone', () => {
    expect(
      isReminderTimeReached(
        new Date('2026-12-28T13:05:00.000Z'),
        'Asia/Ho_Chi_Minh',
        '20:00',
        [1],
      ),
    ).toBe(true);
  });

  it('does not run after the two-hour window', () => {
    expect(
      isReminderTimeReached(
        new Date('2026-12-28T15:30:00.000Z'),
        'Asia/Ho_Chi_Minh',
        '20:00',
        [1],
      ),
    ).toBe(false);
  });

  it('uses a selected weekday rather than the server weekday', () => {
    expect(
      isReminderTimeReached(
        new Date('2026-12-28T13:05:00.000Z'),
        'America/New_York',
        '20:00',
        [1],
      ),
    ).toBe(false);
  });
});
