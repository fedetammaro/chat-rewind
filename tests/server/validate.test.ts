import { describe, expect, it } from 'vitest';
import { isCoverage } from '../../src/server/validate.ts';

describe('isCoverage', () => {
  it('accepts a valid range inside the year', () => {
    expect(isCoverage(2026, '2026-01-01', '2026-12-31')).toBe(true);
    expect(isCoverage(2026, '2026-05-05', '2026-05-05')).toBe(true);
  });

  it('returns false instead of throwing on out-of-range dates', () => {
    expect(isCoverage(2026, '2026-13-01', '2026-12-31')).toBe(false);
    expect(isCoverage(2026, '2026-01-01', '2026-00-10')).toBe(false);
  });

  it('rejects dates that roll over, like Feb 30', () => {
    expect(isCoverage(2026, '2026-02-30', '2026-03-31')).toBe(false);
  });

  it('rejects dates outside the year or non-strings', () => {
    expect(isCoverage(2026, '2025-12-31', '2026-01-02')).toBe(false);
    expect(isCoverage(2026, '2026-01-01', '2027-01-01')).toBe(false);
    expect(isCoverage(2026, 20260101, '2026-12-31')).toBe(false);
  });

  it('rejects first after last', () => {
    expect(isCoverage(2026, '2026-06-02', '2026-06-01')).toBe(false);
  });
});
