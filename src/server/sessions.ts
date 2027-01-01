import { randomBytes } from 'node:crypto';

const SWEEP_THRESHOLD = 10_000;

export class SessionStore<T> {
  private readonly sessions = new Map<string, { data: T; expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly now: () => number;
  private lastSweep = -Infinity;

  constructor(ttlMs: number, now: () => number) {
    this.ttlMs = ttlMs;
    this.now = now;
  }

  create(data: T): string {
    const t = this.now();
    // Sweep at most once per ttl: each sweep is O(n), and an expired session then lingers at most one extra ttl.
    if (this.sessions.size > SWEEP_THRESHOLD && t >= this.lastSweep + this.ttlMs) {
      this.lastSweep = t;
      for (const [token, s] of this.sessions) if (t >= s.expiresAt) this.sessions.delete(token);
    }
    const token = randomBytes(32).toString('base64url');
    this.sessions.set(token, { data, expiresAt: t + this.ttlMs });
    return token;
  }

  get(token: string): T | undefined {
    const s = this.sessions.get(token);
    if (!s) return undefined;
    if (this.now() >= s.expiresAt) {
      this.sessions.delete(token);
      return undefined;
    }
    return s.data;
  }

  delete(token: string): void {
    this.sessions.delete(token);
  }

  deleteWhere(pred: (data: T) => boolean): void {
    for (const [token, s] of this.sessions) if (pred(s.data)) this.sessions.delete(token);
  }
}
