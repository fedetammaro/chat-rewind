import { describe, expect, it, vi } from 'vitest';
import { SessionStore } from '../../src/server/sessions.ts';

function setup(ttl = 1000) {
  let t = 5000;
  const store = new SessionStore<{ chatId: string }>(ttl, () => t);
  return { store, tick: (n: number) => (t += n) };
}

describe('SessionStore', () => {
  it('creates 43-char base64url tokens', () => {
    const { store } = setup();
    const a = store.create({ chatId: 'a' });
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(store.create({ chatId: 'a' })).not.toBe(a);
  });

  it('expires at exactly ttlMs', () => {
    const { store, tick } = setup();
    const token = store.create({ chatId: 'a' });
    tick(999);
    expect(store.get(token)).toEqual({ chatId: 'a' });
    tick(1);
    expect(store.get(token)).toBeUndefined();
  });

  it('returns undefined for unknown tokens', () => {
    expect(setup().store.get('nope')).toBeUndefined();
  });

  it('deletes one session', () => {
    const { store } = setup();
    const t1 = store.create({ chatId: 'a' });
    const t2 = store.create({ chatId: 'a' });
    store.delete(t1);
    expect(store.get(t1)).toBeUndefined();
    expect(store.get(t2)).toBeDefined();
  });

  it('deleteWhere removes only matching sessions', () => {
    const { store } = setup();
    const a = store.create({ chatId: 'a' });
    const b = store.create({ chatId: 'b' });
    store.deleteWhere((d) => d.chatId === 'a');
    expect(store.get(a)).toBeUndefined();
    expect(store.get(b)).toEqual({ chatId: 'b' });
  });

  it('scans the map at most once per ttl while live sessions keep arriving', () => {
    const { store } = setup();
    const scan = vi.spyOn(Map.prototype, Symbol.iterator);
    try {
      for (let i = 0; i < 20000; i++) store.create({ chatId: 'a' });
      const bigScans = scan.mock.contexts.filter((m) => (m as Map<unknown, unknown>).size > 10_000).length;
      expect(bigScans).toBeLessThanOrEqual(1);
    } finally {
      scan.mockRestore();
    }
  });
});
