import { describe, expect, it } from 'vitest';
import { compareYears, computeYearStats, guessFullYear } from '../../../src/core/stats';
import { chat, m } from './helpers';

describe('computeYearStats', () => {
  it('computes a serializable YearStats for one year only', () => {
    const c = chat([m('2025-06-01 10:00', 'A'), m('2026-01-01 00:03', 'A', 'buon anno'), m('2026-01-01 00:05', 'B', 'auguri'), m('2027-01-01 10:00', 'B')]);
    const s = computeYearStats(c, 2026, 'private');
    expect(s).toMatchObject({ version: 1, year: 2026, app: 'telegram', kind: 'private', title: 'Test', totals: { messages: 2 } });
    expect(s.coverage.fullYear).toBe(true);
    expect(s.firstOfYear).toMatchObject({ text: 'buon anno' });
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    expect(s.previousYear).toBeUndefined();
  });
  it('keeps hostile sender names in every per-sender field', () => {
    const c = chat([
      m('2026-01-01 10:00', '__proto__'), m('2026-01-01 10:01', 'toString', 'x', { replyTo: '__proto__' }),
      m('2026-01-01 10:02', 'constructor', 'x', { reactions: [{ emoji: '❤', from: '__proto__' }] }),
      m('2026-01-01 10:03', 'Anna', 'x', { replyTo: 'constructor' }), m('2026-01-01 10:04', '__proto__', 'x', { replyTo: 'toString' }),
    ]);
    const s = computeYearStats(c, 2026, 'group');
    expect(Object.entries(s.totals.bySender)).toEqual([['__proto__', 2], ['toString', 1], ['constructor', 1], ['Anna', 1]]);
    expect(Object.entries(s.starters)).toEqual([['__proto__', 1], ['toString', 0], ['constructor', 0], ['Anna', 0]]);
    expect(Object.entries(s.repliesReceived)).toEqual([['__proto__', 1], ['toString', 1], ['constructor', 1], ['Anna', 0]]);
    expect(Object.entries(s.replyMedianSeconds).map(([k]) => k)).toEqual(['__proto__', 'toString', 'constructor', 'Anna']);
    expect(Object.entries(s.reactions!.bySender)).toEqual([['__proto__', 1]]);
    expect(s.titles.some((t) => t.sender === '__proto__')).toBe(true);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
  it('throws when the year has no messages', () => {
    expect(() => computeYearStats(chat([m('2025-06-01 10:00', 'A')]), 2026, 'private')).toThrow(RangeError);
  });
  it('compares with the previous year', () => {
    const cur = computeYearStats(chat([m('2026-01-01 10:00', 'A'), m('2026-01-02 10:00', 'A'), m('2026-01-03 10:00', 'A')]), 2026, 'private');
    const prev = computeYearStats(chat([m('2025-01-01 10:00', 'A'), m('2025-01-02 10:00', 'A')]), 2025, 'private');
    expect(compareYears(cur, prev)).toEqual({ messages: 2, deltaPct: 50 });
  });
  describe('year coverage', () => {
    it('honours fullYear=true on a short span (365 days, 366 in a leap year)', () => {
      const c = chat([m('2025-03-01 10:00', 'A'), m('2025-03-02 10:00', 'A')]);
      expect(computeYearStats(c, 2025, 'private', { fullYear: true })).toMatchObject({ coverage: { fullYear: true }, totals: { perDay: 2 / 365 } });
      const l = chat([m('2024-03-01 10:00', 'A'), m('2024-03-02 10:00', 'A')]);
      expect(computeYearStats(l, 2024, 'private', { fullYear: true }).totals.perDay).toBe(2 / 366);
    });
    it('honours fullYear=false on a multi-year export (span days)', () => {
      const c = chat([m('2025-06-01 10:00', 'A'), m('2026-03-01 10:00', 'A'), m('2026-03-04 10:00', 'A'), m('2027-01-01 10:00', 'A')]);
      expect(computeYearStats(c, 2026, 'private', { fullYear: false })).toMatchObject({ coverage: { fullYear: false }, totals: { perDay: 2 / 4 } });
    });
    it('guesses full for a Jan 1 to Dec 31 single-year export', () => {
      const c = chat([m('2026-01-01 00:10', 'A'), m('2026-12-31 23:50', 'A')]);
      expect(guessFullYear(c, 2026)).toBe(true);
      expect(computeYearStats(c, 2026, 'private').coverage.fullYear).toBe(true);
    });
    it('guesses partial for a Jan 2 to Dec 31 export', () => {
      const c = chat([m('2026-01-02 10:00', 'A'), m('2026-12-31 23:50', 'A')]);
      expect(guessFullYear(c, 2026)).toBe(false);
      expect(computeYearStats(c, 2026, 'private').coverage.fullYear).toBe(false);
    });
    it('guesses full when the export has messages before and after the year', () => {
      expect(guessFullYear(chat([m('2025-06-01 10:00', 'A'), m('2026-05-01 10:00', 'A'), m('2027-01-01 10:00', 'A')]), 2026)).toBe(true);
    });
    it('judges full-year coverage on Rome days, not UTC', () => {
      const c = chat([{ ...m('2026-01-01 00:30', 'A'), ts: Date.parse('2025-12-31T23:30:00Z') }, m('2026-12-31 12:00', 'A')]);
      expect(guessFullYear(c, 2026)).toBe(true);
    });
    it('throws RangeError from guessFullYear when the year has no messages', () => {
      expect(() => guessFullYear(chat([m('2025-06-01 10:00', 'A')]), 2026)).toThrow(RangeError);
    });
  });
});
