import { describe, expect, it, vi } from 'vitest';
import { FailureLimiter } from '../../src/server/limiter.ts';

function setup() {
  let t = 0;
  const limiter = new FailureLimiter({ max: 3, windowMs: 1000, now: () => t });
  return { limiter, tick: (n: number) => (t += n) };
}

describe('FailureLimiter', () => {
  it('blocks after max failures within the window', () => {
    const { limiter, tick } = setup();
    limiter.fail('k');
    tick(1);
    limiter.fail('k');
    expect(limiter.blocked('k')).toBe(false);
    limiter.fail('k');
    expect(limiter.blocked('k')).toBe(true);
    tick(998); // +999 from the first fail
    expect(limiter.blocked('k')).toBe(true);
    tick(1); // +1000
    expect(limiter.blocked('k')).toBe(false);
  });

  it('keeps keys independent and reset unblocks', () => {
    const { limiter } = setup();
    for (let i = 0; i < 3; i++) limiter.fail('a');
    expect(limiter.blocked('a')).toBe(true);
    expect(limiter.blocked('b')).toBe(false);
    limiter.reset('a');
    expect(limiter.blocked('a')).toBe(false);
  });

  it('sweeps expired entries so memory stays bounded', () => {
    const { limiter, tick } = setup();
    for (let i = 0; i < 20000; i++) limiter.fail(`k${i}`);
    tick(1000);
    limiter.fail('extra');
    expect(limiter.size).toBeLessThanOrEqual(10001);
  });

  it('scans the map at most once per window while live keys keep arriving', () => {
    const { limiter } = setup();
    const scan = vi.spyOn(Map.prototype, Symbol.iterator);
    try {
      for (let i = 0; i < 20000; i++) limiter.fail(`k${i}`);
      const bigScans = scan.mock.contexts.filter((m) => (m as Map<unknown, unknown>).size > 10_000).length;
      expect(bigScans).toBeLessThanOrEqual(1);
    } finally {
      scan.mockRestore();
    }
  });
});
