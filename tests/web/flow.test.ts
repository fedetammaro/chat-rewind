import { beforeAll, describe, expect, it } from 'vitest';
import * as envelope from '../../src/core/crypto/envelope.ts';
import type { YearStats } from '../../src/core/stats/types.ts';
import { loadMusic, loadYear, slugFromPath, unlock } from '../../src/web/viewer/flow.ts';
import type { FlowDeps, Unlocked } from '../../src/web/viewer/flow.ts';

const { blobAad, createDataKey, deriveSecrets, encryptJson, randomSalt, wrapDataKey } = envelope;
const SLUG = 'AAAAAAAAAAAAAAAAAAAAAA';
const CHAT_ID = 'chat-1';
const PASSWORD = 'mela rossa gatto luna';
const STATS = { quote: 'ci vediamo al bar' } as unknown as YearStats;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

interface Call { url: string; init?: RequestInit }
function fakeFetch(...responses: (Response | Error)[]): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const queue = [...responses];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = queue.shift();
    if (next === undefined) throw new Error('unexpected fetch');
    if (next instanceof Error) throw next;
    return next;
  }) as unknown as typeof fetch;
  return { fetch: fn, calls };
}
const deps = (f: typeof fetch): FlowDeps => ({ fetch: f, crypto: envelope });

let salt: string;
let keys: Awaited<ReturnType<typeof deriveSecrets>>;
let dataKey: CryptoKey;
let wrappedKey: string;
let goodBlob: string;
let slugBlob: string;

beforeAll(async () => {
  salt = randomSalt();
  keys = await deriveSecrets(PASSWORD, salt);
  dataKey = await createDataKey();
  wrappedKey = await wrapDataKey(dataKey, keys.wrappingKey);
  goodBlob = await encryptJson(dataKey, STATS, blobAad(CHAT_ID, 2026));
  slugBlob = await encryptJson(dataKey, STATS, blobAad(SLUG, 2026));
}, 60_000);

const y = (year: number) => ({ year, firstDate: `${year}-01-01`, lastDate: `${year}-12-31`, fullYear: true });
const unlockBody = (over: object = {}) => ({ chatId: CHAT_ID, wrappedKey, years: [y(2024), y(2026), y(2025)], ...over });

describe('unlock', () => {
  it('fetches the salt, posts the derived token and sorts years descending', async () => {
    const { fetch: f, calls } = fakeFetch(json({ salt }), json(unlockBody()));
    const r = await unlock(SLUG, PASSWORD, deps(f));
    expect(calls[0]!.url).toBe(`/api/v/${SLUG}/salt`);
    expect(calls[1]!.url).toBe(`/api/v/${SLUG}/unlock`);
    expect(calls[1]!.init!.method).toBe('POST');
    expect(new Headers(calls[1]!.init!.headers).get('Content-Type')).toBe('application/json');
    expect(calls[1]!.init!.body).toBe(JSON.stringify({ authToken: keys.authToken }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.chatId).toBe(CHAT_ID);
      expect(r.value.years.map((x) => x.year)).toEqual([2026, 2025, 2024]);
    }
  });

  it.each([[401, 'invalid'], [400, 'invalid'], [429, 'rate_limited'], [403, 'network'], [500, 'network']])(
    'maps unlock status %i to %s', async (status, error) => {
      const { fetch: f } = fakeFetch(json({ salt }), json({}, status));
      expect(await unlock(SLUG, PASSWORD, deps(f))).toEqual({ ok: false, error });
    });

  it('maps a salt 500 to network', async () => {
    const { fetch: f } = fakeFetch(json({}, 500));
    expect(await unlock(SLUG, PASSWORD, deps(f))).toEqual({ ok: false, error: 'network' });
  });

  it('maps a rejected fetch to network', async () => {
    const { fetch: f } = fakeFetch(new TypeError('offline'));
    expect(await unlock(SLUG, PASSWORD, deps(f))).toEqual({ ok: false, error: 'network' });
  });

  it('maps a wrappedKey that does not unwrap to broken', async () => {
    const other = await deriveSecrets('altra password', salt);
    const bad = await wrapDataKey(dataKey, other.wrappingKey);
    const { fetch: f } = fakeFetch(json({ salt }), json(unlockBody({ wrappedKey: bad })));
    expect(await unlock(SLUG, PASSWORD, deps(f))).toEqual({ ok: false, error: 'broken' });
  });

  it('maps malformed 200 bodies to broken', async () => {
    const { fetch: f } = fakeFetch(new Response('not json', { status: 200 }));
    expect(await unlock(SLUG, PASSWORD, deps(f))).toEqual({ ok: false, error: 'broken' });
    const { fetch: g } = fakeFetch(json({ salt }), json({ chatId: CHAT_ID }));
    expect(await unlock(SLUG, PASSWORD, deps(g))).toEqual({ ok: false, error: 'broken' });
  });

  it('rethrows unexpected errors from crypto', async () => {
    const { fetch: f } = fakeFetch(json({ salt }));
    const boom = { ...envelope, deriveSecrets: () => Promise.reject(new RangeError('boom')) };
    await expect(unlock(SLUG, PASSWORD, { fetch: f, crypto: boom })).rejects.toThrow('boom');
  });
});

describe('loadYear', () => {
  const u = (): Unlocked => ({ chatId: CHAT_ID, dataKey, years: [] });

  it('decrypts the year with the chatId as AAD', async () => {
    const { fetch: f, calls } = fakeFetch(json({ blob: goodBlob }));
    expect(await loadYear(SLUG, u(), 2026, deps(f))).toEqual({ ok: true, value: STATS });
    expect(calls[0]!.url).toBe(`/api/v/${SLUG}/years/2026`);
  });

  it('gives broken for a blob bound to the slug', async () => {
    const { fetch: f } = fakeFetch(json({ blob: slugBlob }));
    expect(await loadYear(SLUG, u(), 2026, deps(f))).toEqual({ ok: false, error: 'broken' });
  });

  it.each([[401, 'expired'], [404, 'broken'], [500, 'network'], [403, 'network']])('maps status %i to %s', async (status, error) => {
    const { fetch: f } = fakeFetch(json({}, status));
    expect(await loadYear(SLUG, u(), 2026, deps(f))).toEqual({ ok: false, error });
  });

  it('maps a rejected fetch to network and malformed body to broken', async () => {
    expect(await loadYear(SLUG, u(), 2026, deps(fakeFetch(new TypeError('x')).fetch))).toEqual({ ok: false, error: 'network' });
    expect(await loadYear(SLUG, u(), 2026, deps(fakeFetch(json({ nope: 1 })).fetch))).toEqual({ ok: false, error: 'broken' });
  });
});

describe('loadMusic', () => {
  const PLAIN = new TextEncoder().encode('ID3 not really music');
  const u = (): Unlocked => ({ chatId: CHAT_ID, dataKey, years: [] });
  const sealed = (year: number) => envelope.encryptBytes(dataKey, PLAIN, envelope.musicAad(CHAT_ID, year));

  it('fetches the year and returns the decrypted bytes', async () => {
    const { fetch: f, calls } = fakeFetch(new Response(await sealed(2026)));
    expect(await loadMusic(SLUG, u(), 2026, deps(f))).toEqual(PLAIN);
    expect(calls[0]!.url).toBe(`/api/v/${SLUG}/years/2026/music`);
  });

  it.each([
    ['a rejected fetch', () => new TypeError('x')],
    ['401', () => json({}, 401)],
    ['404', () => json({}, 404)],
    ['a truncated body', () => new Response('x')],
    ['a body that fails mid-stream', () => new Response(new ReadableStream({ start: (c) => c.error(new TypeError('terminated')) }))],
  ])('gives nothing for %s', async (_, response) => {
    expect(await loadMusic(SLUG, u(), 2026, deps(fakeFetch(response()).fetch))).toBeUndefined();
  });

  it('hands the signal to fetch, and gives nothing once it is aborted', async () => {
    const stop = new AbortController();
    const { fetch: f, calls } = fakeFetch(new DOMException('left', 'AbortError'));
    stop.abort();
    expect(await loadMusic(SLUG, u(), 2026, deps(f), stop.signal)).toBeUndefined();
    expect(calls[0]!.init?.signal).toBe(stop.signal);
  });

  it('gives nothing for bytes encrypted for another year', async () => {
    const { fetch: f } = fakeFetch(new Response(await sealed(2025)));
    expect(await loadMusic(SLUG, u(), 2026, deps(f))).toBeUndefined();
  });
});

describe('slugFromPath', () => {
  it.each([['/r/AAAA', 'AAAA'], ['/r/', ''], ['/r/a/b', 'a'], ['/x', '']])('%s -> %s', (p, s) => {
    expect(slugFromPath(p)).toBe(s);
  });
});

describe('storage', () => {
  it('never touches web storage', async () => {
    const trap = { get() { throw new Error('storage touched'); } };
    const saved = ['localStorage', 'sessionStorage'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
    for (const [k] of saved) Object.defineProperty(globalThis, k, { ...trap, configurable: true });
    try {
      const { fetch: f } = fakeFetch(json({ salt }), json(unlockBody()), json({ blob: goodBlob }));
      const r = await unlock(SLUG, PASSWORD, deps(f));
      expect(r.ok).toBe(true);
      if (r.ok) expect((await loadYear(SLUG, r.value, 2026, deps(f))).ok).toBe(true);
    } finally {
      for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete (globalThis as Record<string, unknown>)[k]; }
    }
  });
});

describe('request body failures', () => {
  it('maps a body that fails to read mid-stream to network, not broken', async () => {
    const cut = new Response(new ReadableStream({ start: (c) => c.error(new TypeError('terminated')) }), { status: 200 });
    const { fetch: f } = fakeFetch(cut);
    const r = await unlock(SLUG, PASSWORD, deps(f));
    expect(r).toEqual({ ok: false, error: 'network' });
  });
});
