import { describe, expect, it } from 'vitest';
import { createApi } from '../../../src/web/admin/api.ts';

type Call = [string, string, unknown];

function fake(res: () => Response | Promise<Response>): { fetch: typeof globalThis.fetch; calls: Call[] } {
  const calls: Call[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push([init?.method ?? 'GET', url, init?.body === undefined ? undefined : JSON.parse(init.body as string)]);
    return res();
  }) as unknown as typeof globalThis.fetch;
  return { fetch: f, calls };
}
const json = (b: unknown, status = 200): Response => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const empty = (status = 204): Response => new Response(null, { status });

describe('admin api: requests', () => {
  it('login posts the password', async () => {
    const { fetch, calls } = fake(() => empty());
    expect(await createApi(fetch).login('pw')).toEqual({ ok: true, value: undefined });
    expect(calls).toEqual([['POST', '/api/admin/login', { password: 'pw' }]]);
  });

  it('logout posts', async () => {
    const { fetch, calls } = fake(() => empty());
    await createApi(fetch).logout();
    expect(calls).toEqual([['POST', '/api/admin/logout', undefined]]);
  });

  it('settings returns the salt', async () => {
    const { fetch, calls } = fake(() => json({ adminSalt: 's' }));
    expect(await createApi(fetch).settings()).toEqual({ ok: true, value: { adminSalt: 's' } });
    expect(calls).toEqual([['GET', '/api/admin/settings', undefined]]);
  });

  it('listChats unwraps the chats array', async () => {
    const { fetch, calls } = fake(() => json({ chats: [{ id: 'a' }] }));
    expect(await createApi(fetch).listChats()).toEqual({ ok: true, value: [{ id: 'a' }] });
    expect(calls).toEqual([['GET', '/api/admin/chats', undefined]]);
  });

  it('createChat posts the body and unwraps the chat', async () => {
    const { fetch, calls } = fake(() => json({ chat: { id: 'a' } }, 201));
    const b = { meta: 'm', passwordSalt: 's', authToken: 't', wrappedKey: 'w', adminWrappedKey: 'x' };
    expect(await createApi(fetch).createChat(b)).toEqual({ ok: true, value: { id: 'a' } });
    expect(calls).toEqual([['POST', '/api/admin/chats', b]]);
  });

  it('putMeta, setPassword, revoke', async () => {
    const { fetch, calls } = fake(() => empty());
    const api = createApi(fetch);
    await api.putMeta('a', 'm');
    await api.setPassword('a', { passwordSalt: 's', authToken: 't', wrappedKey: 'w' });
    await api.revoke('a');
    expect(calls).toEqual([
      ['PUT', '/api/admin/chats/a/meta', { meta: 'm' }],
      ['PUT', '/api/admin/chats/a/password', { passwordSalt: 's', authToken: 't', wrappedKey: 'w' }],
      ['POST', '/api/admin/chats/a/revoke', undefined],
    ]);
  });

  it('reissue returns the slug', async () => {
    const { fetch, calls } = fake(() => json({ slug: 'new' }));
    expect(await createApi(fetch).reissue('a')).toEqual({ ok: true, value: { slug: 'new' } });
    expect(calls).toEqual([['POST', '/api/admin/chats/a/reissue', undefined]]);
  });

  it('putYear and getYear', async () => {
    const put = fake(() => empty());
    const b = { blob: 'b', firstDate: '2026-01-01', lastDate: '2026-12-31', fullYear: true };
    await createApi(put.fetch).putYear('a', 2026, b);
    expect(put.calls).toEqual([['PUT', '/api/admin/chats/a/years/2026', b]]);
    const get = fake(() => json({ blob: 'b' }));
    expect(await createApi(get.fetch).getYear('a', 2026)).toEqual({ ok: true, value: { blob: 'b' } });
    expect(get.calls).toEqual([['GET', '/api/admin/chats/a/years/2026', undefined]]);
  });

  it('encodes the chat id in the path', async () => {
    const { fetch, calls } = fake(() => empty());
    await createApi(fetch).revoke('a/b');
    expect(calls[0]![1]).toBe('/api/admin/chats/a%2Fb/revoke');
  });
});

describe('admin api: errors', () => {
  it('maps 401 on login to invalid and elsewhere to unauthorized', async () => {
    const { fetch } = fake(() => json({ error: 'x' }, 401));
    const api = createApi(fetch);
    expect(await api.login('p')).toEqual({ ok: false, error: 'invalid' });
    expect(await api.listChats()).toEqual({ ok: false, error: 'unauthorized' });
  });

  it.each([[429, 'rate_limited'], [404, 'not_found'], [400, 'bad_request'], [500, 'network']])('maps %i to %s', async (status, error) => {
    const { fetch } = fake(() => json({}, status));
    expect(await createApi(fetch).revoke('a')).toEqual({ ok: false, error });
  });

  it('maps a rejected fetch to network', async () => {
    const { fetch } = fake(() => Promise.reject(new TypeError('down')));
    expect(await createApi(fetch).settings()).toEqual({ ok: false, error: 'network' });
  });

  it('maps an unreadable success body to network', async () => {
    const { fetch } = fake(() => new Response('<html>', { status: 200 }));
    expect(await createApi(fetch).settings()).toEqual({ ok: false, error: 'network' });
  });
});

describe('admin api: music', () => {
  function raw(res: () => Response): { fetch: typeof globalThis.fetch; calls: [string, string, RequestInit['headers'], unknown][] } {
    const calls: [string, string, RequestInit['headers'], unknown][] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push([init?.method ?? 'GET', url, init?.headers, init?.body]);
      return res();
    }) as unknown as typeof globalThis.fetch;
    return { fetch: f, calls };
  }
  const path = '/api/admin/chats/a%2Fb/years/2026/music';

  it('putMusic sends the bytes as an octet stream', async () => {
    const { fetch, calls } = raw(() => empty());
    const data = new Uint8Array([0, 1, 255]);
    expect(await createApi(fetch).putMusic('a/b', 2026, data)).toEqual({ ok: true, value: undefined });
    expect(calls).toEqual([['PUT', path, { 'Content-Type': 'application/octet-stream' }, data]]);
  });

  it('getMusic returns the bytes', async () => {
    const { fetch, calls } = raw(() => new Response(new Uint8Array([9, 0, 255])));
    expect(await createApi(fetch).getMusic('a/b', 2026)).toEqual({ ok: true, value: new Uint8Array([9, 0, 255]) });
    expect(calls).toEqual([['GET', path, undefined, undefined]]);
  });

  it('deleteMusic sends DELETE', async () => {
    const { fetch, calls } = raw(() => empty());
    expect(await createApi(fetch).deleteMusic('a/b', 2026)).toEqual({ ok: true, value: undefined });
    expect(calls).toEqual([['DELETE', path, undefined, undefined]]);
  });

  it('a 404 gives not_found', async () => {
    const api = createApi(raw(() => json({}, 404)).fetch);
    const notFound = { ok: false, error: 'not_found' };
    expect(await api.putMusic('a', 2026, new Uint8Array(1))).toEqual(notFound);
    expect(await api.getMusic('a', 2026)).toEqual(notFound);
    expect(await api.deleteMusic('a', 2026)).toEqual(notFound);
  });
});
