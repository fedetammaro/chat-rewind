import { describe, expect, it } from 'vitest';
import { ADMIN_PASSWORD, makeApp } from './helpers.ts';

const JSON_H = { 'Content-Type': 'application/json' };
const WINDOW = 15 * 60 * 1000;

function setup() {
  const ctx = makeApp();
  const login = (password: unknown = ADMIN_PASSWORD, ip?: string) =>
    ctx.app.request('/api/admin/login', {
      method: 'POST', headers: { ...JSON_H, ...(ip ? { 'CF-Connecting-IP': ip } : {}) }, body: JSON.stringify({ password }),
    });
  const settings = (cookie?: string) => ctx.app.request('/api/admin/settings', { headers: cookie ? { Cookie: cookie } : {} });
  const session = async () => (await login()).headers.get('set-cookie')!.split(';')[0]!;
  return { ...ctx, login, settings, session };
}

describe('admin login', () => {
  it('sets a scoped session cookie', async () => {
    const res = await setup().login();
    expect(res.status).toBe(204);
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toMatch(/^rw_admin=/);
    for (const part of ['Path=/api/admin', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Max-Age=43200']) expect(cookie).toContain(part);
  });

  it('rejects wrong passwords, case-sensitively', async () => {
    const { login } = setup();
    for (const pw of ['nope', 'Admin-test-pw']) {
      const res = await login(pw);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'invalid' });
    }
  });

  it('rejects malformed bodies', async () => {
    const { app, login } = setup();
    for (const body of [{}, { password: 1 }]) {
      const res = await app.request('/api/admin/login', { method: 'POST', headers: JSON_H, body: JSON.stringify(body) });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'bad_request' });
    }
    expect((await app.request('/api/admin/login', { method: 'POST', body: '{"password":"x"}' })).status).toBe(400);
    expect((await login('')).status).toBe(401);
  });
});

describe('auth guard', () => {
  it('rejects missing, forged and expired sessions', async () => {
    const { settings, session, clock } = setup();
    for (const cookie of [undefined, 'rw_admin=made-up']) {
      const res = await settings(cookie);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
    const cookie = await session();
    clock.now += 12 * 3600 * 1000;
    expect((await settings(cookie)).status).toBe(401);
  });

  it('serves settings with a valid session', async () => {
    const { settings, session, store } = setup();
    const res = await settings(await session());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ adminSalt: store.adminSalt() });
  });

  it('logout invalidates the session', async () => {
    const { app, settings, session } = setup();
    const cookie = await session();
    const res = await app.request('/api/admin/logout', { method: 'POST', headers: { Cookie: cookie } });
    expect(res.status).toBe(204);
    expect((await settings(cookie)).status).toBe(401);
  });

  it('logout without a session is unauthorized', async () => {
    expect((await setup().app.request('/api/admin/logout', { method: 'POST' })).status).toBe(401);
  });
});

describe('login rate limits', () => {
  it('blocks an IP after 5 failures, even with the right password', async () => {
    const { login, clock } = setup();
    for (let i = 0; i < 5; i++) expect((await login('bad', '1.1.1.1')).status).toBe(401);
    const blocked = await login(ADMIN_PASSWORD, '1.1.1.1');
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ error: 'rate_limited' });
    expect((await login(ADMIN_PASSWORD, '2.2.2.2')).status).toBe(204);
    clock.now += WINDOW;
    expect((await login(ADMIN_PASSWORD, '1.1.1.1')).status).toBe(204);
  });

  it('limits parallel wrong-password bursts', async () => {
    const { login } = setup();
    const statuses = (await Promise.all(Array.from({ length: 10 }, () => login('bad', '3.3.3.3')))).map((r) => r.status);
    expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(5);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(5);
  });

  it('resets the IP counter after a successful login', async () => {
    const { login } = setup();
    for (let i = 0; i < 4; i++) expect((await login('bad', '4.4.4.4')).status).toBe(401);
    expect((await login(ADMIN_PASSWORD, '4.4.4.4')).status).toBe(204);
    for (let i = 0; i < 5; i++) expect((await login('bad', '4.4.4.4')).status).toBe(401);
  });

  it('blocks everyone after 20 failures across IPs', async () => {
    const { login, clock } = setup();
    for (let i = 0; i < 20; i++) expect((await login('bad', `10.0.0.${i}`)).status).toBe(401);
    expect((await login(ADMIN_PASSWORD, '10.9.9.9')).status).toBe(429);
    clock.now += WINDOW;
    expect((await login(ADMIN_PASSWORD, '10.9.9.9')).status).toBe(204);
  }, 20_000);
});
