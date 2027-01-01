import { readFileSync } from 'node:fs';
import { blobAad, createDataKey, deriveSecrets, encryptBytes, encryptJson, musicAad, randomSalt, wrapDataKey } from '../src/core/crypto/envelope.ts';
import { encodeMeta, PLACEHOLDER_META } from '../src/web/admin/meta.ts';
import type { ChatMeta } from '../src/web/admin/meta.ts';
import type { ChatExport, ChatKind } from '../src/core/model.ts';
import { compareYears, computeYearStats } from '../src/core/stats/index.ts';
import type { YearStats } from '../src/core/stats/types.ts';
import { ADMIN_PASSPHRASE, GROUP_MESSAGE, LONG_MESSAGE, longYearExport, tgGroupExport, waPrivateExport } from './fixtures.ts';
import type { State } from './fixtures.ts';

const PASSWORDS = {
  waPrivate: 'mela rossa gatto luna',
  tgGroup: 'pera verde cane sole',
  longYear: 'noce dolce fiume neve',
  revoked: 'uva nera pesce vento',
  empty: 'kiwi blu lupo mare',
  unreadable: 'fico alto orso lago',
};
const JSON_H = { 'Content-Type': 'application/json' };

async function ok(res: Response, what: string): Promise<Response> {
  if (!res.ok) throw new Error(`seed: ${what} failed with ${res.status}`);
  return res;
}

export async function seed(baseURL: string, adminPassword: string): Promise<State['chats']> {
  const login = await ok(await fetch(`${baseURL}/api/admin/login`, { method: 'POST', headers: JSON_H, body: JSON.stringify({ password: adminPassword }) }), 'login');
  const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
  const admin = async (method: string, path: string, body?: unknown): Promise<Response> =>
    ok(await fetch(`${baseURL}/api/admin${path}`, { method, headers: { ...JSON_H, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }), `${method} ${path}`);

  const { adminSalt } = await (await admin('GET', '/settings')).json() as { adminSalt: string };
  const adminKeys = await deriveSecrets(ADMIN_PASSPHRASE, adminSalt);

  async function createChat(password: string, info?: Omit<ChatMeta, 'v' | 'password' | 'names'>): Promise<{ id: string; slug: string; dataKey: CryptoKey }> {
    const passwordSalt = randomSalt();
    const keys = await deriveSecrets(password, passwordSalt);
    const dataKey = await createDataKey();
    const res = await admin('POST', '/chats', {
      meta: PLACEHOLDER_META, passwordSalt, authToken: keys.authToken,
      wrappedKey: await wrapDataKey(dataKey, keys.wrappingKey),
      adminWrappedKey: await wrapDataKey(dataKey, adminKeys.wrappingKey),
    });
    const { chat } = await res.json() as { chat: { id: string; slug: string } };
    if (info) {
      const meta = await encodeMeta(dataKey, chat.id, { v: 1, ...info, password, names: {} });
      await admin('PUT', `/chats/${chat.id}/meta`, { meta });
    }
    return { ...chat, dataKey };
  }

  async function putYear(chat: { id: string; dataKey: CryptoKey }, stats: YearStats): Promise<void> {
    const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
    await admin('PUT', `/chats/${chat.id}/years/${stats.year}`, {
      blob: await encryptJson(chat.dataKey, stats, blobAad(chat.id, stats.year)),
      firstDate: iso(stats.coverage.first), lastDate: iso(stats.coverage.last), fullYear: stats.coverage.fullYear,
    });
  }

  async function putMusic(chat: { id: string; dataKey: CryptoKey }, year: number): Promise<void> {
    const plain = new Uint8Array(readFileSync('tests/fixtures/silence.mp3'));
    await ok(await fetch(`${baseURL}/api/admin/chats/${chat.id}/years/${year}/music`, {
      method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', Cookie: cookie },
      body: await encryptBytes(chat.dataKey, plain, musicAad(chat.id, year)),
    }), `PUT music ${year}`);
  }

  const stats = (chat: ChatExport, year: number, kind: ChatKind, fullYear: boolean): YearStats => computeYearStats(chat, year, kind, { fullYear });

  const wa = await createChat(PASSWORDS.waPrivate, { title: 'Marco', app: 'whatsapp', kind: 'private' });
  const waExport = waPrivateExport();
  const wa2025 = stats(waExport, 2025, 'private', true);
  const wa2026 = stats(waExport, 2026, 'private', false);
  wa2026.previousYear = compareYears(wa2026, wa2025);
  await putYear(wa, wa2025);
  await putYear(wa, wa2026);
  await putMusic(wa, 2025);
  await putMusic(wa, 2026);

  const tg = await createChat(PASSWORDS.tgGroup, { title: 'Gruppo Calcetto', app: 'telegram', kind: 'group' });
  await putYear(tg, { ...stats(tgGroupExport(), 2026, 'group', true), message: GROUP_MESSAGE });

  const long = await createChat(PASSWORDS.longYear, { title: 'Luca', app: 'whatsapp', kind: 'private' });
  await putYear(long, { ...stats(longYearExport(), 2026, 'private', true), message: LONG_MESSAGE });

  const revoked = await createChat(PASSWORDS.revoked, { title: 'Revocata', app: 'whatsapp', kind: 'private' });
  await admin('POST', `/chats/${revoked.id}/revoke`);

  const empty = await createChat(PASSWORDS.empty, { title: 'Vuota', app: 'whatsapp', kind: 'private' });

  const unreadable = await createChat(PASSWORDS.unreadable);

  const entry = (c: { id: string; slug: string }, password: string) => ({ id: c.id, slug: c.slug, password });
  return {
    waPrivate: entry(wa, PASSWORDS.waPrivate), tgGroup: entry(tg, PASSWORDS.tgGroup), longYear: entry(long, PASSWORDS.longYear),
    revoked: entry(revoked, PASSWORDS.revoked), empty: entry(empty, PASSWORDS.empty), unreadable: entry(unreadable, PASSWORDS.unreadable),
  };
}
