import {
  validateReminderSettings,
  type ReminderSettingsInput,
} from '../reminder-rules';

describe('reminder rules', () => {
  it('accepts half-hour times and weekdays', () => {
    const input: ReminderSettingsInput = {
      inAppEnabled: true,
      emailEnabled: false,
      localTime: '20:30',
      weekdays: [1, 3, 5],
    };

    expect(validateReminderSettings(input)).toEqual(input);
  });

  it('rejects times that are not on the half hour', () => {
    expect(() =>
      validateReminderSettings({
        inAppEnabled: true,
        emailEnabled: false,
        localTime: '20:15',
        weekdays: [1],
      }),
    ).toThrow();
  });

  it('rejects an enabled channel without a weekday', () => {
    expect(() =>
      validateReminderSettings({
        inAppEnabled: false,
        emailEnabled: true,
        localTime: '20:00',
        weekdays: [],
      }),
    ).toThrow();
  });

  it('allows both channels to be off', () => {
    expect(
      validateReminderSettings({
        inAppEnabled: false,
        emailEnabled: false,
        localTime: '20:00',
        weekdays: [],
      }),
    ).toEqual({
      inAppEnabled: false,
      emailEnabled: false,
      localTime: '20:00',
      weekdays: [],
    });
  });
});
