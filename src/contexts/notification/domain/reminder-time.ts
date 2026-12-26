export interface LearnerLocalTime {
  date: string;
  weekday: number;
  minutes: number;
}

export function getLearnerLocalTime(
  now: Date,
  timeZone: string,
): LearnerLocalTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  const date = `${value('year')}-${value('month')}-${value('day')}`;
  const weekday = new Date(`${date}T12:00:00.000Z`).getUTCDay();

  return {
    date,
    weekday: weekday === 0 ? 7 : weekday,
    minutes: Number(value('hour')) * 60 + Number(value('minute')),
  };
}

export function isReminderTimeReached(
  now: Date,
  timeZone: string,
  localTime: string,
  weekdays: number[],
): boolean {
  const local = getLearnerLocalTime(now, timeZone);
  if (!weekdays.includes(local.weekday)) return false;

  const [hour, minute] = localTime.split(':').map(Number);
  const chosenMinutes = hour * 60 + minute;
  return local.minutes >= chosenMinutes && local.minutes <= chosenMinutes + 120;
}
