import { describe, expect, it } from 'vitest';
import { hashAuthToken } from '../../src/core/crypto/envelope.ts';
import { adminCookie, makeApp } from './helpers.ts';

const JSON_H = { 'Content-Type': 'application/json' };
const TOKEN = 'a'.repeat(43);
const NEW_TOKEN = 'b'.repeat(43);
const SALT = 's'.repeat(22);
const KEY = 'k'.repeat(54);
const chatBody = () => ({ meta: 'bWV0YQ', passwordSalt: SALT, authToken: TOKEN, wrappedKey: KEY, adminWrappedKey: 'w'.repeat(54) });
const coverage = { firstDate: '2026-01-03', lastDate: '2026-12-30', fullYear: false };

async function setup() {
  const ctx = makeApp();
  const cookie = await adminCookie(ctx.app);
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = JSON_H) =>
    ctx.app.request(`/api/admin${path}`, {
      method, headers: { ...headers, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body),
    });
  const create = async () => (await (await call('POST', '/chats', chatBody())).json() as { chat: { id: string; slug: string } }).chat;
  const unlock = (slug: string, authToken = TOKEN) =>
    ctx.app.request(`/api/v/${slug}/unlock`, { method: 'POST', headers: JSON_H, body: JSON.stringify({ authToken }) });
  const viewerCookie = async (slug: string) => (await unlock(slug)).headers.get('set-cookie')!.split(';')[0]!;
  const viewYear = (slug: string, vc: string) => ctx.app.request(`/api/v/${slug}/years/2026`, { headers: { Cookie: vc } });
  return { ...ctx, call, create, unlock, viewerCookie, viewYear };
}

describe('create and list', () => {
  it('stores the hashed token, hides the verifier, and lists the chat', async () => {
    const { call, store } = await setup();
    const res = await call('POST', '/chats', chatBody());
    expect(res.status).toBe(201);
    const { chat } = await res.json() as { chat: Record<string, unknown> & { id: string } };
    expect(chat).not.toHaveProperty('verifier');
    expect(chat.slug).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(store.chatById(chat.id)!.verifier).toBe(await hashAuthToken(TOKEN));
    const list = await (await call('GET', '/chats')).json() as { chats: { id: string }[] };
    expect(list.chats.map((c) => c.id)).toEqual([chat.id]);
  });

  it.each([
    ['meta empty', { meta: '' }], ['meta not b64u', { meta: 'a b' }], ['meta too long', { meta: 'a'.repeat(16385) }],
    ['meta number', { meta: 1 }], ['salt short', { passwordSalt: 's'.repeat(21) }], ['token long', { authToken: 'a'.repeat(44) }],
    ['token bad char', { authToken: '+'.repeat(43) }], ['wrappedKey short', { wrappedKey: 'k'.repeat(53) }],
    ['adminWrappedKey missing', { adminWrappedKey: undefined }],
  ])('rejects %s and stores nothing', async (_name, patch) => {
    const { call, store } = await setup();
    const res = await call('POST', '/chats', { ...chatBody(), ...patch });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'bad_request' });
    expect(store.listChats()).toEqual([]);
  });

  it('rejects a non-JSON content type and a JSON array', async () => {
    const { call, store } = await setup();
    expect((await call('POST', '/chats', chatBody(), { 'Content-Type': 'text/plain' })).status).toBe(400);
    expect((await call('POST', '/chats', [chatBody()])).status).toBe(400);
    expect(store.listChats()).toEqual([]);
  });
});

describe('meta', () => {
  it('updates and 404s on unknown ids', async () => {
    const { call, create, store } = await setup();
    const chat = await create();
    expect((await call('PUT', `/chats/${chat.id}/meta`, { meta: 'bmV3' })).status).toBe(204);
    expect(store.chatById(chat.id)!.meta).toBe('bmV3');
    const res = await call('PUT', '/chats/nope/meta', { meta: 'bmV3' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expect((await call('PUT', `/chats/${chat.id}/meta`, { meta: '' })).status).toBe(400);
    expect(store.chatById(chat.id)!.meta).toBe('bmV3');
  });
});

describe('year upload', () => {
  const put = (call: Awaited<ReturnType<typeof setup>>['call'], id: string, year: string, patch: object = {}) =>
    call('PUT', `/chats/${id}/years/${year}`, { blob: 'YmxvYg', ...coverage, ...patch });

  it('upserts and returns the same blob', async () => {
    const { call, create } = await setup();
    const { id } = await create();
    expect((await put(call, id, '2026')).status).toBe(204);
    expect((await put(call, id, '2026', { blob: 'bmV3' })).status).toBe(204);
    expect(await (await call('GET', `/chats/${id}/years/2026`)).json()).toEqual({ blob: 'bmV3' });
  });

  it('404s on unknown chat or year', async () => {
    const { call, create } = await setup();
    const { id } = await create();
    expect((await put(call, 'nope', '2026')).status).toBe(404);
    expect((await call('GET', `/chats/${id}/years/2026`)).status).toBe(404);
    expect((await call('GET', `/chats/${id}/years/abcd`)).status).toBe(404);
  });

  it.each([
    ['first in 2025', { firstDate: '2025-12-31' }], ['first after last', { firstDate: '2026-12-31' }],
    ['Feb 30', { lastDate: '2026-02-30' }], ['fullYear string', { fullYear: 'yes' }],
    ['blob too long', { blob: 'a'.repeat(3_000_001) }], ['blob empty', { blob: '' }], ['blob not b64u', { blob: '***' }],
  ])('rejects %s', async (_n, patch) => {
    const { call, create, store } = await setup();
    const { id } = await create();
    expect((await put(call, id, '2026', patch)).status).toBe(400);
    expect(store.years(id)).toEqual([]);
  });

  it('rejects year 1969 and a non-numeric year', async () => {
    const { call, create, store } = await setup();
    const { id } = await create();
    expect((await put(call, id, '1969', { firstDate: '1969-01-01', lastDate: '1969-01-02' })).status).toBe(400);
    expect((await put(call, id, 'abcd')).status).toBe(400);
    expect(store.years(id)).toEqual([]);
  });

  it('accepts ~2.9 MB and rejects a 4 MiB body with 413', async () => {
    const { call, create, store } = await setup();
    const { id } = await create();
    expect((await put(call, id, '2026', { blob: 'a'.repeat(2_900_000) })).status).toBe(204);
    const big = await put(call, id, '2026', { blob: 'a'.repeat(4 * 1024 * 1024) });
    expect(big.status).toBe(413);
    expect(await big.json()).toEqual({ error: 'too_large' });
    expect(store.getYearBlob(id, 2026)).toHaveLength(2_900_000);
  });
});

describe('ending viewer access', () => {
  const actions: [string, (s: Awaited<ReturnType<typeof setup>>, id: string) => Promise<Response> | Response][] = [
    ['password reset', (s, id) => s.call('PUT', `/chats/${id}/password`, { passwordSalt: 'n'.repeat(22), authToken: NEW_TOKEN, wrappedKey: 'm'.repeat(54) })],
    ['revoke', (s, id) => s.call('POST', `/chats/${id}/revoke`)],
    ['reissue', (s, id) => s.call('POST', `/chats/${id}/reissue`)],
  ];

  it.each(actions)('%s ends the old rw_view session', async (_n, act) => {
    const s = await setup();
    const chat = await s.create();
    await s.call('PUT', `/chats/${chat.id}/years/2026`, { blob: 'YmxvYg', ...coverage });
    const vc = await s.viewerCookie(chat.slug);
    expect((await s.viewYear(chat.slug, vc)).status).toBe(200);
    const res = await act(s, chat.id);
    expect([200, 204]).toContain(res.status);
    const after = await s.viewYear(s.store.chatById(chat.id)!.slug, vc);
    expect(after.status).toBe(401);
    expect(await after.json()).toEqual({ error: 'invalid' });
    expect((await s.viewYear(chat.slug, vc)).status).toBe(401);
  });

  it('password reset: old token fails, new one works', async () => {
    const s = await setup();
    const chat = await s.create();
    await s.call('PUT', `/chats/${chat.id}/password`, { passwordSalt: 'n'.repeat(22), authToken: NEW_TOKEN, wrappedKey: 'm'.repeat(54) });
    expect((await s.unlock(chat.slug, TOKEN)).status).toBe(401);
    expect((await s.unlock(chat.slug, NEW_TOKEN)).status).toBe(200);
    expect(s.store.chatById(chat.id)!.passwordSalt).toBe('n'.repeat(22));
  });

  it('revoke blocks unlock; reissue gives a new slug and the old one looks unknown', async () => {
    const s = await setup();
    const chat = await s.create();
    await s.call('POST', `/chats/${chat.id}/revoke`);
    expect((await s.unlock(chat.slug)).status).toBe(401);
    const res = await s.call('POST', `/chats/${chat.id}/reissue`);
    expect(res.status).toBe(200);
    const { slug } = await res.json() as { slug: string };
    expect(slug).not.toBe(chat.slug);
    expect((await s.unlock(slug)).status).toBe(200);

    const unknown = 'u'.repeat(22);
    const oldUnlock = await s.unlock(chat.slug);
    const unknownUnlock = await s.unlock(unknown);
    expect(oldUnlock.status).toBe(unknownUnlock.status);
    expect(await oldUnlock.json()).toEqual(await unknownUnlock.json());
    const oldSalt = await (await s.app.request(`/api/v/${chat.slug}/salt`)).json() as { salt: string };
    expect(oldSalt.salt).not.toBe(SALT);
  });

  it('404s on unknown ids and validates the password body', async () => {
    const s = await setup();
    const chat = await s.create();
    for (const p of ['password', 'revoke', 'reissue']) {
      const res = await s.call(p === 'password' ? 'PUT' : 'POST', `/chats/nope/${p}`,
        p === 'password' ? { passwordSalt: SALT, authToken: TOKEN, wrappedKey: KEY } : undefined);
      expect(res.status).toBe(404);
    }
    const bad = await s.call('PUT', `/chats/${chat.id}/password`, { passwordSalt: SALT, authToken: 'x', wrappedKey: KEY });
    expect(bad.status).toBe(400);
    expect(s.store.chatById(chat.id)!.verifier).toBe(await hashAuthToken(TOKEN));
  });
});

describe('auth guard', () => {
  it('rejects every admin chat route without the cookie', async () => {
    const { app } = await setup();
    const routes: [string, string][] = [
      ['GET', '/chats'], ['POST', '/chats'], ['PUT', '/chats/x/meta'], ['PUT', '/chats/x/password'],
      ['POST', '/chats/x/revoke'], ['POST', '/chats/x/reissue'], ['PUT', '/chats/x/years/2026'], ['GET', '/chats/x/years/2026'],
    ];
    for (const [method, path] of routes) {
      const res = await app.request(`/api/admin${path}`, { method, headers: JSON_H, body: method === 'GET' ? undefined : '{}' });
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
  });
});
