import { describe, it, expect } from 'vitest';
import { romeParts, romeToInstant } from '../../src/core/time';

describe('romeParts', () => {
  it('maps 2025-12-31T23:30Z to Rome new year', () => {
    expect(romeParts(Date.UTC(2025, 11, 31, 23, 30))).toEqual({
      year: 2026, month: 1, day: 1, hour: 0, minute: 30, weekday: 3, date: '2026-01-01',
    });
  });
  it('uses summer time in July', () => {
    expect(romeParts(Date.UTC(2026, 6, 15, 10, 0)).hour).toBe(12);
  });

  it('date is zero-padded YYYY-MM-DD in Rome time, unlike the UTC slice the admin preview used', () => {
    const ts = Date.UTC(2025, 2, 31, 22, 30); // 2025-04-01 00:30 in Rome (CEST)
    expect(romeParts(ts).date).toBe('2025-04-01');
    expect(new Date(ts).toISOString().slice(0, 10)).toBe('2025-03-31');
    expect(romeParts(Date.UTC(2025, 0, 5, 12)).date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('romeToInstant', () => {
  it('converts winter local time', () => {
    expect(romeToInstant(2026, 1, 1, 0, 3)).toBe(1767222180000);
  });
  it('converts summer local time', () => {
    expect(romeToInstant(2026, 7, 15, 12, 0)).toBe(Date.UTC(2026, 6, 15, 10, 0));
  });
  it('moves a nonexistent spring-forward time ahead one hour', () => {
    expect(romeToInstant(2026, 3, 29, 2, 30)).toBe(Date.UTC(2026, 2, 29, 1, 30));
  });
  it('picks the first occurrence of an ambiguous fall-back time', () => {
    expect(romeToInstant(2026, 10, 25, 2, 30)).toBe(Date.UTC(2026, 9, 25, 0, 30));
  });
  it('round-trips every hour of a leap day', () => {
    for (let h = 0; h < 24; h++) {
      const p = romeParts(romeToInstant(2028, 2, 29, h, 15));
      expect([p.month, p.day, p.hour, p.minute]).toEqual([2, 29, h, 15]);
    }
  });
  it('rejects out-of-range fields', () => {
    expect(() => romeToInstant(2026, 13, 1, 0, 0)).toThrow(RangeError);
    expect(() => romeToInstant(2026, 2, 30, 0, 0)).toThrow(RangeError);
    expect(() => romeToInstant(2026, 1, 1, 24, 0)).toThrow(RangeError);
  });
});
