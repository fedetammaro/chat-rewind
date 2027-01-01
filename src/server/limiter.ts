const SWEEP_THRESHOLD = 10_000;

export class FailureLimiter {
  private readonly entries = new Map<string, { count: number; start: number }>();
  private readonly max: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private lastSweep = -Infinity;

  constructor(opts: { max: number; windowMs: number; now: () => number }) {
    this.max = opts.max;
    this.windowMs = opts.windowMs;
    this.now = opts.now;
  }

  get size(): number {
    return this.entries.size;
  }

  blocked(key: string): boolean {
    const e = this.entries.get(key);
    return e !== undefined && e.count >= this.max && this.now() < e.start + this.windowMs;
  }

  fail(key: string): void {
    const t = this.now();
    // Sweep at most once per window: each sweep is O(n), and an expired entry then lingers at most one extra window.
    if (this.entries.size > SWEEP_THRESHOLD && t >= this.lastSweep + this.windowMs) {
      this.lastSweep = t;
      for (const [k, e] of this.entries) if (t >= e.start + this.windowMs) this.entries.delete(k);
    }
    const e = this.entries.get(key);
    if (e && t < e.start + this.windowMs) e.count++;
    else this.entries.set(key, { count: 1, start: t });
  }

  reset(key: string): void {
    this.entries.delete(key);
  }
}
