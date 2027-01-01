import { beforeAll, describe, expect, it } from 'vitest';
import {
  blobAad, createDataKey, decryptJson, deriveSecrets, encryptJson, unwrapDataKey, wrapDataKey,
} from '../../../src/core/crypto/envelope.ts';
import type { ChatSummary } from '../../../src/server/store.ts';
import type { YearStats } from '../../../src/core/stats/types.ts';
import type { AdminApi, ApiError, Result } from '../../../src/web/admin/api.ts';
import { PLACEHOLDER_META } from '../../../src/web/admin/meta.ts';
import type { ChatMeta } from '../../../src/web/admin/meta.ts';
import * as ops from '../../../src/web/admin/ops.ts';
import type { BuiltYear } from '../../../src/web/admin/years.ts';

const meta: ChatMeta = { v: 1, title: 'Marco segreto', app: 'whatsapp', kind: 'private', password: 'mela rossa gatto luna', names: { Tu: 'Federico' } };
const ok = <T>(value: T): Result<T, ApiError> => ({ ok: true, value });

function fakeApi(): { api: AdminApi; chats: Map<string, ChatSummary>; blobs: Map<string, string>; log: string[]; bodies: unknown[]; failMeta: { on: boolean } } {
  const chats = new Map<string, ChatSummary>();
  const blobs = new Map<string, string>();
  const log: string[] = [];
  const bodies: unknown[] = [];
  const failMeta = { on: false };
  const music = new Map<string, Uint8Array<ArrayBuffer>>();
  let n = 0;
  const api = {
    createChat: async (b) => {
      bodies.push(b);
      log.push('createChat');
      const id = `c${++n}`;
      const s = { id, slug: `s${n}`, meta: b.meta, passwordSalt: b.passwordSalt, wrappedKey: b.wrappedKey, adminWrappedKey: b.adminWrappedKey, createdAt: 1, revokedAt: null, years: [], views: 0, lastViewedAt: null } as ChatSummary;
      chats.set(id, s);
      return ok(s);
    },
    putMeta: async (id, m) => {
      bodies.push({ meta: m });
      log.push('putMeta');
      if (failMeta.on) return { ok: false, error: 'network' };
      chats.set(id, { ...chats.get(id)!, meta: m });
      return ok(undefined);
    },
    setPassword: async (id, b) => {
      bodies.push(b);
      log.push('setPassword');
      chats.set(id, { ...chats.get(id)!, passwordSalt: b.passwordSalt, wrappedKey: b.wrappedKey });
      return ok(undefined);
    },
    putYear: async (id, year, b) => {
      log.push('putYear');
      blobs.set(`${id}/${year}`, b.blob);
      const c = chats.get(id)!;
      const years = [...c.years.filter((y) => y.year !== year), { year, firstDate: b.firstDate, lastDate: b.lastDate, fullYear: b.fullYear, uploadedAt: 1 }];
      chats.set(id, { ...c, years });
      return ok(undefined);
    },
    getYear: async (id, year) => ok({ blob: blobs.get(`${id}/${year}`)! }),
    putMusic: async (id, year, data) => { log.push('putMusic'); music.set(`${id}/${year}`, data); return ok(undefined); },
    getMusic: async (id, year) => {
      const data = music.get(`${id}/${year}`);
      return data ? ok(data) : { ok: false, error: 'not_found' };
    },
    deleteMusic: async (id, year) => { log.push('deleteMusic'); music.delete(`${id}/${year}`); return ok(undefined); },
    revoke: async (id) => { log.push('revoke'); chats.set(id, { ...chats.get(id)!, revokedAt: 5 }); return ok(undefined); },
    reissue: async () => { log.push('reissue'); return ok({ slug: 'fresh' }); },
    listChats: async () => ok([...chats.values()]),
  } as Partial<AdminApi> as AdminApi;
  return { api, chats, blobs, log, bodies, failMeta };
}

const stats = (year: number, title: string): YearStats => ({ version: 1, year, app: 'whatsapp', kind: 'private', title } as unknown as YearStats);
const built = (year: number, title = 'Marco segreto'): BuiltYear => ({ year, stats: stats(year, title), firstDate: `${year}-01-01`, lastDate: `${year}-03-01`, fullYear: false });

let adminKey: CryptoKey;
beforeAll(async () => {
  adminKey = await globalThis.crypto.subtle.generateKey({ name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
});

async function created(f = fakeApi()) {
  const r = await ops.createChat(f.api, adminKey, meta);
  if (!r.ok) throw new Error(r.error);
  return { f, chat: r.value };
}

describe('chat operations', () => {
  it('createChat then openChats gives back the meta', async () => {
    const { f, chat } = await created();
    expect(chat.meta).toEqual(meta);
    const r = await ops.openChats(f.api, adminKey);
    expect(r.ok && r.value.map((c) => c.meta)).toEqual([meta]);
  });

  it('createChat sends no readable title or password', async () => {
    const { f } = await created();
    const sent = JSON.stringify(f.bodies);
    expect(sent).not.toContain('Marco');
    expect(sent).not.toContain(meta.password);
    expect(sent).not.toContain('Federico');
    expect(f.bodies[0]).toMatchObject({ meta: PLACEHOLDER_META });
    expect(f.log).toEqual(['createChat', 'putMeta']);
  });

  it('createChat reports a failed meta write', async () => {
    const f = fakeApi();
    f.failMeta.on = true;
    expect(await ops.createChat(f.api, adminKey, meta)).toEqual({ ok: false, error: 'network' });
  });

  it('openChats gives meta null for a placeholder meta', async () => {
    const f = fakeApi();
    const dataKey = await createDataKey();
    await f.api.createChat({ meta: PLACEHOLDER_META, passwordSalt: 's', authToken: 't', wrappedKey: 'w', adminWrappedKey: await wrapDataKey(dataKey, adminKey) });
    const r = await ops.openChats(f.api, adminKey);
    expect(r.ok && r.value.map((c) => c.meta)).toEqual([null]);
  });

  it('openChats fails with broken when the admin key cannot unwrap', async () => {
    const { f } = await created();
    const other = await globalThis.crypto.subtle.generateKey({ name: 'AES-KW', length: 256 }, true, ['wrapKey', 'unwrapKey']);
    expect(await ops.openChats(f.api, other)).toEqual({ ok: false, error: 'broken' });
  });

  it('writeMeta stores the new meta', async () => {
    const { f, chat } = await created();
    const r = await ops.writeMeta(f.api, chat, { ...meta, names: {} });
    expect(r.ok && r.value.meta).toEqual({ ...meta, names: {} });
    const opened = await ops.openChats(f.api, adminKey);
    expect(opened.ok && opened.value[0]!.meta?.names).toEqual({});
  });

  it('changePassword writes the password before the meta, and the new password unlocks', async () => {
    const { f, chat } = await created();
    f.log.length = 0;
    const r = await ops.changePassword(f.api, chat, 'pera verde cane sole', meta);
    expect(r.ok && r.value.meta?.password).toBe('pera verde cane sole');
    expect(f.log).toEqual(['setPassword', 'putMeta']);
    const s = f.chats.get(chat.summary.id)!;
    const { wrappingKey } = await deriveSecrets('pera verde cane sole', s.passwordSalt);
    await expect(unwrapDataKey(s.wrappedKey, wrappingKey)).resolves.toBeDefined();
  });

  it('changePassword keeps the new password reachable when the meta write fails', async () => {
    const { f, chat } = await created();
    f.failMeta.on = true;
    expect(await ops.changePassword(f.api, chat, 'pera verde cane sole', meta)).toEqual({ ok: false, error: 'network' });
    expect(f.log.slice(-2)).toEqual(['setPassword', 'putMeta']);
    const s = f.chats.get(chat.summary.id)!;
    const { wrappingKey } = await deriveSecrets('pera verde cane sole', s.passwordSalt);
    await expect(unwrapDataKey(s.wrappedKey, wrappingKey)).resolves.toBeDefined();
  });

  it('uploadYear then loadYear round-trips', async () => {
    const { f, chat } = await created();
    expect(await ops.uploadYear(f.api, chat, built(2026))).toEqual({ ok: true, value: undefined });
    expect(await ops.loadYear(f.api, chat, 2026)).toEqual({ ok: true, value: stats(2026, 'Marco segreto') });
  });

  it('loadYear gives broken on a blob encrypted for another year', async () => {
    const { f, chat } = await created();
    f.blobs.set(`${chat.summary.id}/2026`, await encryptJson(chat.dataKey, stats(2025, 'x'), blobAad(chat.summary.id, 2025)));
    expect(await ops.loadYear(f.api, chat, 2026)).toEqual({ ok: false, error: 'broken' });
  });

  it('retitle re-encrypts every year with the new title and keeps the dates', async () => {
    const { f, chat } = await created();
    await ops.uploadYear(f.api, chat, built(2025));
    await ops.uploadYear(f.api, chat, { ...built(2026), fullYear: true });
    const opened = await ops.openChats(f.api, adminKey);
    const current = opened.ok ? opened.value[0]! : chat;
    const r = await ops.retitle(f.api, current, 'Nuovo titolo');
    expect(r.ok && r.value.meta?.title).toBe('Nuovo titolo');
    for (const year of [2025, 2026]) {
      const dec = await decryptJson<YearStats>(chat.dataKey, f.blobs.get(`${chat.summary.id}/${year}`)!, blobAad(chat.summary.id, year));
      expect(dec.title).toBe('Nuovo titolo');
    }
    const years = f.chats.get(chat.summary.id)!.years;
    expect(years.map((y) => [y.year, y.firstDate, y.lastDate, y.fullYear])).toEqual([
      [2025, '2025-01-01', '2025-03-01', false], [2026, '2026-01-01', '2026-03-01', true],
    ]);
  });

  it('revoke and reissue', async () => {
    const { f, chat } = await created();
    expect(await ops.revoke(f.api, chat)).toEqual({ ok: true, value: undefined });
    expect(await ops.reissue(f.api, chat)).toEqual({ ok: true, value: 'fresh' });
    expect(f.log.slice(-2)).toEqual(['revoke', 'reissue']);
  });

  it('passwordInSync is true for a freshly created chat', async () => {
    const { chat } = await created();
    expect(await ops.passwordInSync(chat)).toBe(true);
  });

  it('passwordInSync is false after setPassword succeeded but the meta write failed', async () => {
    const { f, chat } = await created();
    f.failMeta.on = true;
    await ops.changePassword(f.api, chat, 'pera verde cane sole', meta);
    f.failMeta.on = false;
    const r = await ops.openChats(f.api, adminKey);
    if (!r.ok) throw new Error(r.error);
    expect(await ops.passwordInSync(r.value[0]!)).toBe(false);
  });

  it('passwordInSync is true for a chat with unreadable meta', async () => {
    const { chat } = await created();
    expect(await ops.passwordInSync({ ...chat, meta: null })).toBe(true);
  });

  /** A chat with 2026 uploaded, reopened so that its summary lists the year. */
  async function withYear() {
    const { f, chat } = await created();
    await ops.uploadYear(f.api, chat, { ...built(2026), fullYear: true });
    const r = await ops.openChats(f.api, adminKey);
    if (!r.ok) throw new Error(r.error);
    return { f, chat: r.value[0]! };
  }

  it('setMessage stores the trimmed message and keeps the stats and the coverage', async () => {
    const { f, chat } = await withYear();
    expect(await ops.setMessage(f.api, chat, 2026, '  Grazie!\nTi voglio bene ❤️ ')).toEqual({ ok: true, value: undefined });
    expect(await ops.loadYear(f.api, chat, 2026)).toEqual({ ok: true, value: { ...stats(2026, 'Marco segreto'), message: 'Grazie!\nTi voglio bene ❤️' } });
    expect(f.chats.get(chat.summary.id)!.years).toMatchObject([{ year: 2026, firstDate: '2026-01-01', lastDate: '2026-03-01', fullYear: true }]);
  });

  it('setMessage with a blank text removes the message', async () => {
    const { f, chat } = await withYear();
    await ops.setMessage(f.api, chat, 2026, 'Grazie');
    await ops.setMessage(f.api, chat, 2026, ' \n ');
    const r = await ops.loadYear(f.api, chat, 2026);
    expect(r.ok && 'message' in r.value).toBe(false);
  });

  it('setMessage on a year that is not uploaded fails with not_found and uploads nothing', async () => {
    const { f, chat } = await withYear();
    f.log.length = 0;
    expect(await ops.setMessage(f.api, chat, 2024, 'Grazie')).toEqual({ ok: false, error: 'not_found' });
    expect(f.log).toEqual([]);
  });

  it('setMessage passes on a load error and uploads nothing', async () => {
    const { f, chat } = await withYear();
    f.log.length = 0;
    const api: AdminApi = { ...f.api, getYear: async () => ({ ok: false, error: 'network' }) };
    expect(await ops.setMessage(api, chat, 2026, 'Grazie')).toEqual({ ok: false, error: 'network' });
    expect(f.log).toEqual([]);
  });

  it('storedMessage gives the message, or undefined without one or without the year', async () => {
    const { f, chat } = await withYear();
    expect(await ops.storedMessage(f.api, chat, 2026)).toEqual({ ok: true, value: undefined });
    await ops.setMessage(f.api, chat, 2026, 'Grazie');
    expect(await ops.storedMessage(f.api, chat, 2026)).toEqual({ ok: true, value: 'Grazie' });
    expect(await ops.storedMessage(f.api, chat, 2024)).toEqual({ ok: true, value: undefined });
  });

  it('storedMessage gives undefined for a broken year but passes on a network error', async () => {
    const { f, chat } = await withYear();
    f.blobs.set(`${chat.summary.id}/2026`, await encryptJson(chat.dataKey, stats(2025, 'x'), blobAad(chat.summary.id, 2025)));
    expect(await ops.storedMessage(f.api, chat, 2026)).toEqual({ ok: true, value: undefined });
    const api: AdminApi = { ...f.api, getYear: async () => ({ ok: false, error: 'network' }) };
    expect(await ops.storedMessage(api, chat, 2026)).toEqual({ ok: false, error: 'network' });
  });

  it('retitle keeps the message', async () => {
    const { f, chat } = await withYear();
    await ops.setMessage(f.api, chat, 2026, 'Grazie');
    await ops.retitle(f.api, chat, 'Nuovo');
    expect(await ops.loadYear(f.api, chat, 2026)).toMatchObject({ ok: true, value: { title: 'Nuovo', message: 'Grazie' } });
  });
});

describe('music operations', () => {
  const original = new Uint8Array(64).map((_, i) => i + 1);

  async function withYears() {
    const { f, chat } = await created();
    await ops.uploadYear(f.api, chat, built(2025));
    await ops.uploadYear(f.api, chat, built(2026));
    const [opened] = await ops.openChats(f.api, adminKey).then((r) => (r.ok ? r.value : []));
    return { f, chat: opened! };
  }

  it('uploadMusic then loadMusic round-trips', async () => {
    const { f, chat } = await withYears();
    expect(await ops.uploadMusic(f.api, chat, 2026, original)).toEqual({ ok: true, value: undefined });
    expect(await ops.loadMusic(f.api, chat, 2026)).toEqual({ ok: true, value: original });
  });

  it('uploadMusic never sends the original bytes', async () => {
    const { f, chat } = await withYears();
    await ops.uploadMusic(f.api, chat, 2026, original);
    const sent = await f.api.getMusic(chat.summary.id, 2026);
    if (!sent.ok) throw new Error(sent.error);
    expect(Buffer.from(sent.value).includes(Buffer.from(original.subarray(0, 16)))).toBe(false);
  });

  it('loadMusic gives broken for music encrypted for another year', async () => {
    const { f, chat } = await withYears();
    await ops.uploadMusic(f.api, chat, 2025, original);
    const other = await f.api.getMusic(chat.summary.id, 2025);
    if (!other.ok) throw new Error(other.error);
    await f.api.putMusic(chat.summary.id, 2026, other.value);
    expect(await ops.loadMusic(f.api, chat, 2026)).toEqual({ ok: false, error: 'broken' });
  });

  it('removeMusic deletes the stored music', async () => {
    const { f, chat } = await withYears();
    await ops.uploadMusic(f.api, chat, 2026, original);
    expect(await ops.removeMusic(f.api, chat, 2026)).toEqual({ ok: true, value: undefined });
    expect(await ops.loadMusic(f.api, chat, 2026)).toEqual({ ok: false, error: 'not_found' });
  });

  it('withMusic adds the flag and removes the key, leaving the other years and the meta alone', async () => {
    const { chat } = await withYears();
    const up = ops.withMusic(chat, 2026, true);
    expect(up.summary.years).toEqual([chat.summary.years[0], { ...chat.summary.years[1], music: true }]);
    expect(up.meta).toBe(chat.meta);
    expect(up.dataKey).toBe(chat.dataKey);
    const down = ops.withMusic(up, 2026, false);
    expect(down.summary).toEqual(chat.summary);
    expect(down.summary.years.some((y) => 'music' in y)).toBe(false);
    expect(chat.summary.years.some((y) => 'music' in y)).toBe(false); // the input is not mutated
  });

  it('passes on an API error', async () => {
    const { f, chat } = await withYears();
    const down = async () => ({ ok: false as const, error: 'network' as const });
    const api: AdminApi = { ...f.api, putMusic: down, getMusic: down, deleteMusic: down };
    const error = { ok: false, error: 'network' };
    expect(await ops.uploadMusic(api, chat, 2026, original)).toEqual(error);
    expect(await ops.loadMusic(api, chat, 2026)).toEqual(error);
    expect(await ops.removeMusic(api, chat, 2026)).toEqual(error);
  });
});
