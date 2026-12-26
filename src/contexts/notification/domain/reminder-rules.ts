export interface ReminderSettingsInput {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  localTime: string;
  weekdays: number[];
}

export function validateReminderSettings(
  input: ReminderSettingsInput,
): ReminderSettingsInput {
  if (!/^([01]\d|2[0-3]):(00|30)$/.test(input.localTime)) {
    throw new Error('Reminder time must be on the half hour');
  }

  const weekdays = [...new Set(input.weekdays)].sort((a, b) => a - b);
  if (weekdays.some((weekday) => weekday < 1 || weekday > 7)) {
    throw new Error('Weekdays must be between 1 and 7');
  }

  if ((input.inAppEnabled || input.emailEnabled) && weekdays.length === 0) {
    throw new Error('At least one weekday is required');
  }

  return {
    inAppEnabled: input.inAppEnabled,
    emailEnabled: input.emailEnabled,
    localTime: input.localTime,
    weekdays,
  };
}
