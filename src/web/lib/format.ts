import type { MediaKind } from '../../core/model.ts';
import type { Quote, YearStats } from '../../core/stats/types.ts';

const TZ = 'Europe/Rome';
const num = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });
const dayFmt = new Intl.DateTimeFormat('it-IT', { timeZone: TZ, day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('it-IT', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const weekdayFmt = new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', weekday: 'long' });

const noDot = (s: string) => s.replace('.', '');

export const fmtInt = (n: number): string => num.format(n);
export const fmtPct = (share: number): string => `${Math.round(share * 100)}%`;
export const fmtDelta = (pct: number): string => `${pct > 0 ? '+' : ''}${Math.round(pct)}%`;
export const fmtDay = (date: string): string => noDot(dayFmt.format(new Date(`${date}T12:00:00Z`)));
export const fmtDateTime = (ts: number): string => `${noDot(dayFmt.format(ts))}, ${timeFmt.format(ts)}`;
export const fmtHour = (h: number): string => `${String(h).padStart(2, '0')}:00`;
// 2024-01-01 (UTC) was a Monday, so day i+1 maps 0 = Monday.
export const fmtWeekday = (i: number): string => weekdayFmt.format(new Date(Date.UTC(2024, 0, 1 + i)));

export function fmtDuration(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function coverageNote(c: YearStats['coverage']): string | null {
  if (c.fullYear) return null;
  return `Dati dal ${noDot(dayFmt.format(c.first))} al ${noDot(dayFmt.format(c.last))}`;
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export function peopleLabel(stats: YearStats): string {
  if (stats.kind === 'group') return `«${stats.title}»`;
  const names = Object.entries(stats.totals.bySender).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  return joinNames(names);
}

export function fmtYearOverYear(prev: NonNullable<YearStats['previousYear']>, year: number): string {
  const last = year - 1;
  return prev.deltaPct === null ? `${fmtInt(prev.messages)} messaggi nel ${last}` : `${fmtDelta(prev.deltaPct)} rispetto al ${last}`;
}

const MEDIA_LABELS: Record<MediaKind, string> = {
  photo: '📷 Foto', video: '🎬 Video', voice: '🎤 Vocale', sticker: 'Sticker', gif: 'GIF', file: '📎 File', other: 'Allegato',
};

/** A caption-less media message has an empty text: show its kind instead. */
export function quoteText(q: Quote): string {
  return q.text !== '' || q.media === undefined ? q.text : MEDIA_LABELS[q.media];
}

export function mediaTotal(m: YearStats['media']): number {
  return m.photo + m.video + m.voice + m.sticker + m.gif + m.file + m.other + m.links;
}
