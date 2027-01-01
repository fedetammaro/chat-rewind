import { describe, expect, it } from 'vitest';
import { TITLE_ORDER } from '../../src/core/stats/titles.ts';
import type { YearStats } from '../../src/core/stats/types.ts';
import { TITLE_NAMES } from '../../src/web/lib/copy.ts';
import {
  coverageNote, fmtDateTime, fmtDay, fmtDelta, fmtDuration, fmtHour, fmtInt, fmtPct, fmtWeekday, fmtYearOverYear,
  joinNames, mediaTotal, peopleLabel, quoteText,
} from '../../src/web/lib/format.ts';

const cov = (fullYear: boolean, first: number, last: number) => ({ fullYear, first, last });
const stats = (kind: YearStats['kind'], title: string, bySender: Record<string, number>) =>
  ({ kind, title, totals: { messages: 30, perDay: 1, bySender } }) as unknown as YearStats;

describe('format', () => {
  it('formats numbers', () => {
    expect(fmtInt(18432)).toBe('18.432');
    expect(fmtPct(0.573)).toBe('57%');
    expect(fmtDelta(23)).toBe('+23%');
    expect(fmtDelta(-5)).toBe('-5%');
    expect(fmtDelta(0)).toBe('0%');
  });
  it('formats dates in Rome time', () => {
    expect(fmtDay('2026-03-14')).toBe('14 mar');
    expect(fmtDateTime(Date.UTC(2025, 11, 31, 23, 3))).toBe('1 gen, 00:03');
    expect(fmtHour(23)).toBe('23:00');
    expect(fmtHour(0)).toBe('00:00');
    expect(fmtWeekday(0)).toBe('lunedì');
    expect(fmtWeekday(6)).toBe('domenica');
  });
  it('formats durations', () => {
    expect(fmtDuration(45)).toBe('45 s');
    expect(fmtDuration(59.6)).toBe('1 min');
    expect(fmtDuration(180)).toBe('3 min');
    expect(fmtDuration(4800)).toBe('1 h 20 min');
  });
  it('notes partial coverage only', () => {
    expect(coverageNote(cov(true, 0, 0))).toBeNull();
    expect(coverageNote(cov(false, Date.UTC(2026, 1, 3, 12), Date.UTC(2026, 11, 28, 12)))).toBe('Dati dal 3 feb al 28 dic');
  });
  it('joins names', () => {
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B'])).toBe('A e B');
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B e C');
  });
  it('labels people', () => {
    expect(peopleLabel(stats('private', 'x', { Marco: 10, Federico: 20 }))).toBe('Federico e Marco');
    expect(peopleLabel(stats('group', 'Calcetto', { A: 1 }))).toBe('«Calcetto»');
  });
  it('names every title', () => {
    for (const id of TITLE_ORDER) expect(TITLE_NAMES[id]).toBeTruthy();
  });
});

describe('fmtYearOverYear', () => {
  it('shows the delta against the previous year', () => {
    expect(fmtYearOverYear({ messages: 1000, deltaPct: 23.4 }, 2026)).toBe('+23% rispetto al 2025');
  });
  it('shows only last year\'s count when the delta is unknown', () => {
    expect(fmtYearOverYear({ messages: 1200, deltaPct: null }, 2026)).toBe('1.200 messaggi nel 2025');
  });
});

describe('quoteText', () => {
  const q = (text: string, media?: 'voice' | 'photo' | 'sticker') => ({ ts: 1, sender: 'A', text, ...(media ? { media } : {}) });
  it('returns the text when there is one', () => {
    expect(quoteText(q('ciao'))).toBe('ciao');
    expect(quoteText(q('guarda qui', 'photo'))).toBe('guarda qui');
  });
  it('labels a caption-less media message by its kind', () => {
    expect(quoteText(q('', 'voice'))).toBe('🎤 Vocale');
    expect(quoteText(q('', 'photo'))).toBe('📷 Foto');
    expect(quoteText(q('', 'sticker'))).toBe('Sticker');
  });
});

describe('mediaTotal', () => {
  it('counts every media kind and links', () => {
    const media = { photo: 1, video: 2, voice: 3, voiceSeconds: null, sticker: 4, gif: 5, file: 6, other: 7, links: 8 };
    expect(mediaTotal(media)).toBe(36);
  });
});
