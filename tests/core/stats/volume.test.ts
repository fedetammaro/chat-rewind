import { describe, it, expect } from 'vitest';
import { sliceYear } from '../../../src/core/stats/types';
import { volumeStats } from '../../../src/core/stats/volume';
import { chat, loc, m } from './helpers';

describe('volume stats', () => {
  it('counts Rome-local new year', () => {
    const c = chat([{ ts: Date.UTC(2025, 11, 31, 23, 30), sender: 'A', text: 'x' }]);
    expect(sliceYear(c, 2026)).toHaveLength(1);
    expect(() => sliceYear(c, 2025)).toThrow(RangeError);
  });
  it('totals and per-sender counts', () => {
    const s = volumeStats(loc([m('2026-01-01 10:00', 'A'), m('2026-01-01 10:01', 'B'), m('2026-01-02 10:00', 'A')]), [], 2026);
    expect(s.totals.messages).toBe(3);
    expect(s.totals.bySender).toEqual({ A: 2, B: 1 });
  });
  it('perDay uses 365 days for a full year and the covered span otherwise', () => {
    const full = [m('2025-12-30 10:00', 'A'), m('2026-01-01 10:00', 'A'), m('2026-12-31 10:00', 'A'), m('2027-01-01 10:00', 'A')];
    const s = volumeStats(loc(full.slice(1, 3)), full, 2026);
    expect(s.coverage.fullYear).toBe(true);
    expect(s.totals.perDay).toBeCloseTo(2 / 365, 10);
    const part = [m('2026-03-01 10:00', 'A'), m('2026-03-10 10:00', 'A')];
    const p = volumeStats(loc(part), part, 2026);
    expect(p.coverage).toEqual({ first: part[0]!.ts, last: part[1]!.ts, fullYear: false });
    expect(p.totals.perDay).toBeCloseTo(2 / 10, 10);
  });
  it('busiest hour and weekday with low-index tie-break', () => {
    const s = volumeStats(loc([m('2026-01-01 09:00', 'A'), m('2026-01-01 21:00', 'A'), m('2026-01-02 21:30', 'A'), m('2026-01-02 09:10', 'A')]), [], 2026);
    expect(s.hourHistogram).toHaveLength(24);
    expect(s.busiestHour).toEqual({ hour: 9, count: 2 });
    expect(s.weekdayHistogram[3]).toBe(2); // 2026-01-01 is Thursday
    expect(s.busiestWeekday).toEqual({ weekday: 3, count: 2 });
  });
  it('busiest day carries its first message', () => {
    const s = volumeStats(loc([m('2026-05-01 08:00', 'B', 'buongiorno'), m('2026-05-01 09:00', 'A'), m('2026-06-01 09:00', 'A')]), [], 2026);
    expect(s.busiestDay).toMatchObject({ date: '2026-05-01', count: 2, first: { sender: 'B', text: 'buongiorno' } });
    expect(s.heatmap).toEqual({ '2026-05-01': 2, '2026-06-01': 1 });
  });
  it('longest streak, earliest wins ties, crosses month ends', () => {
    const days = ['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-03', '2026-03-01', '2026-03-02', '2026-03-03'];
    const s = volumeStats(loc(days.map((d) => m(`${d} 12:00`, 'A'))), [], 2026);
    expect(s.longestStreak).toEqual({ days: 3, start: '2026-01-30', end: '2026-02-01' });
  });
  it('streak counts across a DST change', () => {
    const s = volumeStats(loc(['2026-03-28', '2026-03-29', '2026-03-30'].map((d) => m(`${d} 23:30`, 'A'))), [], 2026);
    expect(s.longestStreak.days).toBe(3);
  });
  it('sorts an unsorted export so coverage and busiest-day first are correct', () => {
    const ms = [m('2026-05-01 09:00', 'A'), m('2026-05-01 08:00', 'B', 'buongiorno'), m('2026-04-01 09:00', 'A')];
    const slice = sliceYear(chat(ms), 2026);
    const s = volumeStats(slice, [], 2026);
    expect(s.coverage.first).toBe(ms[2]!.ts);
    expect(s.coverage.last).toBe(ms[0]!.ts);
    expect(s.busiestDay.first.text).toBe('buongiorno');
  });
  it('does not mutate the input when sorting', () => {
    const ms = [m('2026-05-01 09:00', 'A'), m('2026-04-01 09:00', 'A')];
    const before = ms.map((x) => x.ts);
    const c = chat(ms);
    sliceYear(c, 2026);
    expect(c.messages.map((x) => x.ts)).toEqual(before);
  });
  it('perDay uses 366 days for a leap full year', () => {
    const full = [m('2027-12-31 10:00', 'A'), m('2028-06-01 10:00', 'A'), m('2029-01-01 10:00', 'A')];
    const s = volumeStats(loc([full[1]!]), full, 2028);
    expect(s.totals.perDay).toBeCloseTo(1 / 366, 10);
  });
  it('busiest day tie goes to the earliest date', () => {
    const s = volumeStats(loc([m('2026-02-01 10:00', 'A'), m('2026-02-01 11:00', 'A'), m('2026-01-05 10:00', 'A'), m('2026-01-05 11:00', 'A')].sort((a, b) => a.ts - b.ts)), [], 2026);
    expect(s.busiestDay.date).toBe('2026-01-05');
  });
});
