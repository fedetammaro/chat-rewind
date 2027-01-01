export const TZ = 'Europe/Rome';

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = Monday .. 6 = Sunday */
  weekday: number;
  date: string;
}

const HOUR_MS = 3_600_000;

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
});

export function romeParts(ts: number): LocalParts {
  const v: Record<string, number> = {};
  for (const p of formatter.formatToParts(ts)) {
    if (p.type !== 'literal') v[p.type] = Number(p.value);
  }
  const { year = 0, month = 0, day = 0, hour = 0, minute = 0 } = v;
  const weekday = (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, hour, minute, weekday, date };
}

/** Rome's UTC offset in ms at instant `ts`. */
function offsetAt(ts: number): number {
  const p = romeParts(ts);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ts / 60_000) * 60_000;
}

export function romeToInstant(
  year: number, month: number, day: number, hour: number, minute: number,
): number {
  const valid =
    Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day) &&
    Number.isInteger(hour) && Number.isInteger(minute) &&
    month >= 1 && month <= 12 && hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 &&
    day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!valid) {
    throw new RangeError(`Invalid Rome local time: ${year}-${month}-${day} ${hour}:${minute}`);
  }
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offsets = [...new Set([-3, 0, 3].map((h) => offsetAt(guess + h * HOUR_MS)))];
  const matches = offsets
    .map((o) => guess - o)
    .filter((t) => {
      const p = romeParts(t);
      return p.year === year && p.month === month && p.day === day && p.hour === hour && p.minute === minute;
    });
  // Spring-forward gap: no instant matches, so shift ahead using the winter (smaller) offset.
  return matches.length > 0 ? Math.min(...matches) : guess - Math.min(...offsets);
}
