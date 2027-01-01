import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseWhatsApp } from '../../../src/core/parse/whatsapp.ts';
import { buildYear, coverage, defaultYear, yearsIn } from '../../../src/web/admin/years.ts';

const chat = parseWhatsApp(readFileSync(new URL('../../fixtures/whatsapp-year.md', import.meta.url), 'utf8'), 'Tu');
const opts = { kind: 'private', fullYear: true, names: { Tu: 'Federico', Chiara: 'Kiki' }, title: 'Kiki ❤️' } as const;

describe('years', () => {
  it('defaultYear picks the newest past year', () => {
    expect(defaultYear([2027, 2026, 2025], 2027)).toBe(2026);
    expect(defaultYear([2026, 2025], 2026)).toBe(2025);
    expect(defaultYear([2026], 2026)).toBe(2026);
    expect(() => defaultYear([], 2026)).toThrow(RangeError);
  });
  it('yearsIn lists years newest first', () => {
    expect(yearsIn(chat)).toEqual([2027, 2026, 2025]);
  });
  it('coverage gives Rome dates', () => {
    const c = coverage(chat, 2026);
    expect(c.first).toBe('2026-01-01');
    expect(typeof c.guess).toBe('boolean');
  });
  it('buildYear uses the given title and renamed senders', () => {
    const { stats } = buildYear(chat, { year: 2026, ...opts });
    expect(JSON.stringify(stats)).not.toContain('Chiara');
    expect(stats.title).toBe('Kiki ❤️');
  });
  it('buildYear fills previousYear from year - 1 only', () => {
    const prev = buildYear(chat, { year: 2025, ...opts }).stats;
    expect(buildYear(chat, { year: 2026, ...opts, previous: prev }).stats.previousYear?.messages).toBe(
      prev.totals.messages,
    );
    expect(buildYear(chat, { year: 2027, ...opts, previous: prev }).stats.previousYear).toBeUndefined();
  });
  it('buildYear throws on a year without messages', () => {
    expect(() => buildYear(chat, { year: 2024, ...opts })).toThrow(RangeError);
  });
});
