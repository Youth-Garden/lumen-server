const DAY_MS = 86_400_000;
const MAX_ZONE_OFFSET_MS = 15 * 3_600_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

export function toLocalDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function startOfWeek(date: Date): Date {
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - daysSinceMonday,
  );
}

/** The day (YYYY-MM-DD) on a calendar in the given time zone. */
export function toDayInZone(instant: Date, timeZone: string): string {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  const parts = new Map(
    formatter.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return [parts.get('year'), parts.get('month'), parts.get('day')].join('-');
}

/** The first instant of a day, which is not always 00:00 on the clock. */
export function startOfDayInZone(day: string, timeZone: string): Date {
  const utcMidnight = Date.parse(day);
  let before = utcMidnight - MAX_ZONE_OFFSET_MS;
  let start = utcMidnight + MAX_ZONE_OFFSET_MS;
  while (start - before > 1) {
    const middle = Math.floor((before + start) / 2);
    if (toDayInZone(new Date(middle), timeZone) < day) before = middle;
    else start = middle;
  }
  return new Date(start);
}

export function addDays(day: string, count: number): string {
  return new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return (Date.parse(to) - Date.parse(from)) / DAY_MS;
}
