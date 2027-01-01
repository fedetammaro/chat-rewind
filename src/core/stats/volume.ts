import type { Message } from '../model';
import { romeParts } from '../time';
import { toQuote } from './types';
import type { LocalMessage, YearStats } from './types';

type VolumeStats = Pick<YearStats, 'coverage' | 'totals' | 'hourHistogram' | 'busiestHour' | 'weekdayHistogram' | 'busiestWeekday' | 'busiestDay' | 'heatmap' | 'longestStreak'>;

const DAY_MS = 86_400_000;

// Day numbers come from the date string so DST days (23h/25h) never skew differences.
function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/** First index of the maximum, so ties go to the lower index. */
function argMax(xs: number[]): number {
  return xs.reduce((best, x, i) => (x > xs[best]! ? i : best), 0);
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Automatic guess: messages exist on both sides of the year, or the year's first/last message sit on Jan 1 / Dec 31 (Rome). */
export function guessFullYear(msgs: LocalMessage[], all: Message[], year: number): boolean {
  const years = all.map((m) => romeParts(m.ts).year);
  return (years.some((y) => y < year) && years.some((y) => y > year))
    || (msgs[0]!.local.date === `${year}-01-01` && msgs[msgs.length - 1]!.local.date === `${year}-12-31`);
}

/** `msgs` must be non-empty and sorted by ts (as returned by sliceYear). `fullYear` overrides the guess. */
export function volumeStats(msgs: LocalMessage[], all: Message[], year: number, fullYear = guessFullYear(msgs, all, year)): VolumeStats {
  const first = msgs[0]!;
  const last = msgs[msgs.length - 1]!;

  const bySender = new Map<string, number>();
  const hourHistogram = new Array<number>(24).fill(0);
  const weekdayHistogram = new Array<number>(7).fill(0);
  const heatmap: Record<string, number> = {};
  const firstOfDay = new Map<string, LocalMessage>();
  for (const m of msgs) {
    bySender.set(m.sender, (bySender.get(m.sender) ?? 0) + 1);
    hourHistogram[m.local.hour]!++;
    weekdayHistogram[m.local.weekday]!++;
    heatmap[m.local.date] = (heatmap[m.local.date] ?? 0) + 1;
    if (!firstOfDay.has(m.local.date)) firstOfDay.set(m.local.date, m);
  }

  const days = fullYear
    ? (isLeap(year) ? 366 : 365)
    : dayNumber(last.local.date) - dayNumber(first.local.date) + 1;

  const dates = Object.keys(heatmap).sort();
  const hour = argMax(hourHistogram);
  const weekday = argMax(weekdayHistogram);
  const busiestDate = dates.reduce((best, d) => (heatmap[d]! > heatmap[best]! ? d : best), dates[0]!);

  let best = { days: 1, start: dates[0]!, end: dates[0]! };
  let runStart = dates[0]!;
  for (let i = 1; i < dates.length; i++) {
    if (dayNumber(dates[i]!) - dayNumber(dates[i - 1]!) !== 1) runStart = dates[i]!;
    const length = dayNumber(dates[i]!) - dayNumber(runStart) + 1;
    if (length > best.days) best = { days: length, start: runStart, end: dates[i]! };
  }

  return {
    coverage: { first: first.ts, last: last.ts, fullYear },
    totals: { messages: msgs.length, perDay: msgs.length / days, bySender: Object.fromEntries(bySender) },
    hourHistogram,
    busiestHour: { hour, count: hourHistogram[hour]! },
    weekdayHistogram,
    busiestWeekday: { weekday, count: weekdayHistogram[weekday]! },
    busiestDay: { date: busiestDate, count: heatmap[busiestDate]!, first: toQuote(firstOfDay.get(busiestDate)!) },
    heatmap,
    longestStreak: best,
  };
}
