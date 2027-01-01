import { describe, expect, it } from 'vitest';
import { MAX_MUSIC_BYTES } from '../../src/core/audio.ts';
import { CIPHER_OVERHEAD, hashAuthToken, randomSalt } from '../../src/core/crypto/envelope.ts';
import { adminCookie, makeApp } from './helpers.ts';

const TOKEN = 'A'.repeat(43);
const OCTETS = { 'Content-Type': 'application/octet-stream' };
const SONG = new Uint8Array(CIPHER_OVERHEAD + 1).fill(7);

async function setup() {
  const ctx = makeApp();
  const make = async () => ctx.store.createChat({
    meta: 'm', passwordSalt: randomSalt(), verifier: await hashAuthToken(TOKEN), wrappedKey: 'wk', adminWrappedKey: 'awk',
  });
  const chat = await make();
  ctx.store.putYear(chat.id, 2026, { blob: 'b', firstDate: '2026-01-01', lastDate: '2026-12-31', fullYear: true });
  const cookie = await adminCookie(ctx.app);
  const path = (year: number | string = 2026) => `/api/admin/chats/${chat.id}/years/${year}/music`;
  const put = (body: Uint8Array<ArrayBuffer> = SONG, year: number | string = 2026, headers: Record<string, string> = OCTETS) =>
    ctx.app.request(path(year), { method: 'PUT', headers: { Cookie: cookie, ...headers }, body });
  const admin = (method: 'GET' | 'DELETE', year: number | string = 2026) =>
    ctx.app.request(path(year), { method, headers: { Cookie: cookie } });
  const unlock = (slug = chat.slug) => ctx.app.request(`/api/v/${slug}/unlock`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ authToken: TOKEN }),
  });
  const login = async (slug = chat.slug) => (await unlock(slug)).headers.get('set-cookie')!.split(';')[0]!;
  const listen = (viewer?: string, year: number | string = 2026) =>
    ctx.app.request(`/api/v/${chat.slug}/years/${year}/music`, viewer ? { headers: { Cookie: viewer } } : {});
  return { ...ctx, chat, make, cookie, path, put, admin, unlock, login, listen };
}

const bytes = async (r: Response) => new Uint8Array(await r.arrayBuffer());

function expectRawBytes(res: Response) {
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('application/octet-stream');
  expect(res.headers.get('cache-control')).toBe('no-store');
}

describe('admin music', () => {
  it('uploads, downloads and deletes', async () => {
    const { put, admin } = await setup();
    expect((await put()).status).toBe(204);
    const res = await admin('GET');
    expectRawBytes(res);
    expect(await bytes(res)).toEqual(SONG);
    expect((await admin('DELETE')).status).toBe(204);
    expect((await admin('GET')).status).toBe(404);
    expect((await admin('DELETE')).status).toBe(404);
  });

  it('refuses a bad year, another content type and a body with no content', async () => {
    const { put, store, chat } = await setup();
    expect((await put(SONG, '20x6')).status).toBe(400);
    expect((await put(SONG, 2026, { 'Content-Type': 'audio/mpeg' })).status).toBe(400);
    expect((await put(SONG, 2026, {})).status).toBe(400);
    expect((await put(new Uint8Array(CIPHER_OVERHEAD))).status).toBe(400);
    expect(store.getMusic(chat.id, 2026)).toBeUndefined();
  });

  it('answers 404 for a year that is not uploaded or not a year', async () => {
    const { put, admin } = await setup();
    expect((await put(SONG, 2025)).status).toBe(404);
    for (const year of [2025, '20x6']) {
      expect((await admin('GET', year)).status).toBe(404);
      expect((await admin('DELETE', year)).status).toBe(404);
    }
  });

  it('accepts a file at the limit and refuses one byte more', async () => {
    const { put, store, chat } = await setup();
    const max = MAX_MUSIC_BYTES + CIPHER_OVERHEAD;
    expect((await put(new Uint8Array(max + 1))).status).toBe(413);
    expect(store.getMusic(chat.id, 2026)).toBeUndefined();
    expect((await put(new Uint8Array(max))).status).toBe(204);
    expect(store.getMusic(chat.id, 2026)?.length).toBe(max);
  });

  it('keeps the small limit on the other routes', async () => {
    const { app, cookie, chat } = await setup();
    const res = await app.request(`/api/admin/chats/${chat.id}/meta`, {
      method: 'PUT', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ meta: 'a'.repeat(65 * 1024) }),
    });
    expect(res.status).toBe(413);
  });

  it('refuses an upload without the cookie before reading it', async () => {
    const { app, path } = await setup();
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (++pulled > 100) return controller.close();
        controller.enqueue(new Uint8Array(1024));
      },
    }, { highWaterMark: 0 });
    const res = await app.request(path(), { method: 'PUT', headers: OCTETS, body, duplex: 'half' } as RequestInit);
    expect(res.status).toBe(401);
    expect(pulled).toBeLessThan(100);
  });

  it('gives the large limit to PUT only', async () => {
    const { app, cookie, path } = await setup();
    const res = await app.request(path(), { method: 'POST', headers: { Cookie: cookie, ...OCTETS }, body: new Uint8Array(65 * 1024) });
    expect(res.status).toBe(413);
  });

  it('requires the admin cookie', async () => {
    const { app, path, store, chat } = await setup();
    store.putMusic(chat.id, 2026, SONG);
    for (const method of ['PUT', 'GET', 'DELETE']) {
      const res = await app.request(path(), { method, headers: OCTETS, ...(method === 'PUT' && { body: SONG }) });
      expect(res.status).toBe(401);
    }
    expect(store.getMusic(chat.id, 2026)).toEqual(SONG);
  });
});

describe('viewer music', () => {
  it('serves the bytes without counting a view', async () => {
    const { store, chat, login, listen } = await setup();
    store.putMusic(chat.id, 2026, SONG);
    const res = await listen(await login());
    expectRawBytes(res);
    expect(await bytes(res)).toEqual(SONG);
    expect(store.listChats()[0]?.views).toBe(0);
  });

  it('answers 404 without music or with a bad year', async () => {
    const { login, listen } = await setup();
    const viewer = await login();
    expect((await listen(viewer)).status).toBe(404);
    expect((await listen(viewer, '20x6')).status).toBe(404);
  });

  it('answers 401 with no cookie, another chat\'s cookie and after revoke', async () => {
    const { store, chat, make, login, listen } = await setup();
    store.putMusic(chat.id, 2026, SONG);
    const viewer = await login();
    const other = await login((await make()).slug);
    expect((await listen()).status).toBe(401);
    expect((await listen(other)).status).toBe(401);
    store.revoke(chat.id);
    expect((await listen(viewer)).status).toBe(401);
  });

  it('flags the years with music on unlock', async () => {
    const { store, chat, unlock } = await setup();
    const years = async () => ((await (await unlock()).json()) as { years: object[] }).years;
    expect((await years())[0]).not.toHaveProperty('music');
    store.putMusic(chat.id, 2026, SONG);
    expect((await years())[0]).toHaveProperty('music', true);
  });
});

describe('music CSP', () => {
  it('allows blob media', async () => {
    const { app } = makeApp();
    const res = await app.request('/admin');
    expect(res.headers.get('content-security-policy')).toContain("media-src 'self' blob:");
  });
});
