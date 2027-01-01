import { afterAll, describe, expect, it, vi } from 'vitest';
import type { YearStats } from '../../src/core/stats/types.ts';

// The language is read once, when the modules load.
vi.stubGlobal('document', { documentElement: { lang: 'en' } });
const f = await import('../../src/web/lib/format.ts');
const { lang } = await import('../../src/web/lib/lang.ts');
afterAll(() => vi.unstubAllGlobals());

describe('English formats', () => {
  it('reads the language from the page', () => expect(lang).toBe('en'));
  it('formats numbers and dates the British way, with a 24-hour clock in Rome time', () => {
    expect(f.fmtInt(18432)).toBe('18,432');
    expect(f.fmtDay('2026-03-14')).toBe('14 Mar');
    expect(f.fmtDateTime(Date.UTC(2025, 11, 31, 23, 3))).toBe('1 Jan, 00:03');
    expect(f.fmtDateTime(Date.UTC(2026, 2, 5, 17, 30))).toBe('5 Mar, 18:30');
    expect(f.fmtWeekday(0)).toBe('Monday');
  });
  it('builds sentences in English', () => {
    expect(f.coverageNote({ fullYear: false, first: Date.UTC(2026, 1, 3, 12), last: Date.UTC(2026, 11, 28, 12) })).toBe('Data from 3 Feb to 28 Dec');
    expect(f.joinNames(['A', 'B', 'C'])).toBe('A, B and C');
    expect(f.peopleLabel({ kind: 'group', title: 'Football' } as YearStats)).toBe('“Football”');
    expect(f.fmtYearOverYear({ messages: 1000, deltaPct: 23.4 }, 2026)).toBe('+23% compared with 2025');
    expect(f.quoteText({ ts: 1, sender: 'A', text: '', media: 'voice' })).toBe('🎤 Voice message');
  });
  it('agrees the noun with the count', () => {
    expect(f.fmtYearOverYear({ messages: 1, deltaPct: null }, 2026)).toBe('1 message in 2025');
    expect(f.fmtYearOverYear({ messages: 1200, deltaPct: null }, 2026)).toBe('1,200 messages in 2025');
  });
});
