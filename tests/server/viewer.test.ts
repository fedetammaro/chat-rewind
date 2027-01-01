import { describe, expect, it } from 'vitest';
import { hashAuthToken, randomSalt } from '../../src/core/crypto/envelope.ts';
import { makeApp } from './helpers.ts';

const TOKEN = 'A'.repeat(43);
const WRONG = 'B'.repeat(43);
const JSON_H = { 'Content-Type': 'application/json' };

async function setup() {
  const ctx = makeApp();
  const make = async () => ctx.store.createChat({
    meta: 'm', passwordSalt: randomSalt(), verifier: await hashAuthToken(TOKEN), wrappedKey: 'wk', adminWrappedKey: 'awk',
  });
  const chat = await make();
  ctx.store.putYear(chat.id, 2026, { blob: 'blob2026', firstDate: '2026-01-01', lastDate: '2026-12-31', fullYear: true });
  const unlock = (slug: string, body: unknown = { authToken: TOKEN }, headers: Record<string, string> = {}) =>
    ctx.app.request(`/api/v/${slug}/unlock`, {
      method: 'POST', headers: { ...JSON_H, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const login = async (slug: string) => (await unlock(slug)).headers.get('set-cookie')!.split(';')[0]!;
  return { ...ctx, chat, make, unlock, login };
}

const headerNames = (r: Response) => [...r.headers.keys()].filter((k) => k !== 'date').sort();

describe('salt', () => {
  it('returns the real salt for active chats, stable fakes otherwise', async () => {
    const { app, chat, store } = await setup();
    const get = async (slug: string) => ((await (await app.request(`/api/v/${slug}/salt`)).json()) as { salt: string }).salt;
    expect(await get(chat.slug)).toBe(chat.passwordSalt);
    const a = await get('A'.repeat(22));
    expect(a).toHaveLength(22);
    expect(await get('A'.repeat(22))).toBe(a);
    expect(await get('B'.repeat(22))).not.toBe(a);
    store.revoke(chat.id);
    const revoked = await get(chat.slug);
    expect(revoked).not.toBe(chat.passwordSalt);
    expect(revoked).toHaveLength(22);
    for (const bad of ['x', 'y'.repeat(300)]) {
      const res = await app.request(`/api/v/${bad}/salt`);
      expect(res.status).toBe(200);
      expect(((await res.json()) as { salt: string }).salt).toHaveLength(22);
    }
  });
});

describe('unlock races', () => {
  it('limits parallel wrong-token bursts', async () => {
    const { chat, unlock } = await setup();
    const statuses = (await Promise.all(Array.from({ length: 15 }, () => unlock(chat.slug, { authToken: WRONG })))).map((r) => r.status);
    expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(10);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(5);
  });
});

describe('unlock', () => {
  it('returns chat data and a scoped cookie', async () => {
    const { chat, unlock } = await setup();
    const res = await unlock(chat.slug);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      chatId: chat.id, wrappedKey: 'wk',
      years: [{ year: 2026, firstDate: '2026-01-01', lastDate: '2026-12-31', fullYear: true }],
    });
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toMatch(/^rw_view=/);
    for (const part of [`Path=/api/v/${chat.slug}`, 'HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=3600']) {
      expect(cookie).toContain(part);
    }
  });

  it('gives identical 401 responses for unknown, revoked, malformed and wrong-password', async () => {
    const { chat, make, store, unlock } = await setup();
    const revoked = await make();
    store.revoke(revoked.id);
    const results = await Promise.all([
      unlock(chat.slug, { authToken: WRONG }), unlock('C'.repeat(22)), unlock(revoked.slug), unlock('short'),
    ]);
    const texts = await Promise.all(results.map((r) => r.text()));
    for (const [i, r] of results.entries()) {
      expect(r.status).toBe(401);
      expect(texts[i]).toBe('{"error":"invalid"}');
      expect(headerNames(r)).toEqual(headerNames(results[0]!));
      expect(r.headers.get('set-cookie')).toBeNull();
    }
  });

  it('rejects malformed bodies with 400, even for unknown slugs', async () => {
    const { chat, app, unlock } = await setup();
    for (const slug of [chat.slug, 'C'.repeat(22)]) {
      for (const body of [{}, { authToken: 'A'.repeat(42) }, { authToken: 5 }, 'not json', '[]']) {
        const res = await unlock(slug, body);
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ error: 'bad_request' });
      }
      const plain = await app.request(`/api/v/${slug}/unlock`, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ authToken: TOKEN }),
      });
      expect(plain.status).toBe(400);
    }
  });

  it('compares the content type exactly, ignoring parameters and case', async () => {
    const { chat, app } = await setup();
    const post = (ct: string) => app.request(`/api/v/${chat.slug}/unlock`, {
      method: 'POST', headers: { 'Content-Type': ct }, body: JSON.stringify({ authToken: TOKEN }),
    });
    const bad = await post('application/jsonx');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'bad_request' });
    expect((await post('application/json; charset=utf-8')).status).toBe(200);
    expect((await post('Application/JSON')).status).toBe(200);
  });

  it('answers the 11th wrong-token unlock identically for real and unknown slugs', async () => {
    const { chat, unlock } = await setup();
    const hammer = async (slug: string, ip: string) => {
      let last!: Response;
      for (let i = 0; i < 11; i++) last = await unlock(slug, { authToken: WRONG }, { 'CF-Connecting-IP': ip });
      return last;
    };
    const real = await hammer(chat.slug, '10.0.0.1');
    const unknown = await hammer('C'.repeat(22), '10.0.0.2');
    expect(real.status).toBe(429);
    expect(unknown.status).toBe(429);
    expect(await unknown.text()).toBe(await real.text());
    expect(headerNames(unknown)).toEqual(headerNames(real));
  });

  it('blocks a slug after 10 failures until the window passes; success resets', async () => {
    const { chat, unlock, clock } = await setup();
    for (let i = 0; i < 9; i++) await unlock(chat.slug, { authToken: WRONG });
    expect((await unlock(chat.slug)).status).toBe(200); // success resets
    for (let i = 0; i < 10; i++) expect((await unlock(chat.slug, { authToken: WRONG })).status).toBe(401);
    const blocked = await unlock(chat.slug);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: 'rate_limited' });
    clock.now += 15 * 60 * 1000;
    expect((await unlock(chat.slug)).status).toBe(200);
  });

  it('blocks an IP after 30 failures across slugs', async () => {
    const { chat, unlock } = await setup();
    const ip = { 'CF-Connecting-IP': '1.2.3.4' };
    for (let i = 0; i < 30; i++) {
      expect((await unlock(`${String(i).padStart(22, 'z')}`, { authToken: WRONG }, ip)).status).toBe(401);
    }
    expect((await unlock(chat.slug, { authToken: TOKEN }, ip)).status).toBe(429);
    expect((await unlock(chat.slug, { authToken: TOKEN }, { 'CF-Connecting-IP': '5.6.7.8' })).status).toBe(200);
  });
});

describe('year blob', () => {
  const year = (app: { request: (p: string, i?: RequestInit) => Response | Promise<Response> }, slug: string, y: string, cookie?: string) =>
    app.request(`/api/v/${slug}/years/${y}`, { headers: cookie ? { Cookie: cookie } : {} });

  it('returns the blob and records a view', async () => {
    const { app, chat, store, login } = await setup();
    const res = await year(app, chat.slug, '2026', await login(chat.slug));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ blob: 'blob2026' });
    expect(store.listChats()[0]!.views).toBe(1);
  });

  it('401 without a session, with an expired one, or after revocation', async () => {
    const { app, chat, store, login, clock } = await setup();
    expect((await year(app, chat.slug, '2026')).status).toBe(401);
    const cookie = await login(chat.slug);
    store.revoke(chat.id);
    const revoked = await year(app, chat.slug, '2026', cookie);
    expect(revoked.status).toBe(401);
    expect(await revoked.json()).toEqual({ error: 'invalid' });
    store.reissue(chat.id);
    const cookie2 = await login(store.chatById(chat.id)!.slug);
    clock.now += 3600 * 1000;
    expect((await year(app, store.chatById(chat.id)!.slug, '2026', cookie2)).status).toBe(401);
  });

  it('404 for a missing or malformed year', async () => {
    const { app, chat, login } = await setup();
    const cookie = await login(chat.slug);
    for (const y of ['2025', '20x6', '1969']) {
      const res = await year(app, chat.slug, y, cookie);
      expect(res.status, y).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
  });

  it('rejects a session from another chat and records no view', async () => {
    const { app, chat, make, store, login } = await setup();
    const other = await make();
    store.putYear(other.id, 2026, { blob: 'other', firstDate: '2026-01-01', lastDate: '2026-02-01', fullYear: false });
    const cookieA = await login(chat.slug);
    const res = await year(app, other.slug, '2026', cookieA);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'invalid' });
    expect(store.listChats().every((c) => c.views === 0)).toBe(true);
  });
});
