import {
  blobAad, createDataKey, DecryptError, decryptBytes, decryptJson, deriveSecrets, encryptBytes, encryptJson, musicAad,
  randomSalt, unwrapDataKey, wrapDataKey,
} from '../../core/crypto/envelope.ts';
import type { YearStats } from '../../core/stats/types.ts';
import type { ChatSummary } from '../../server/store.ts';
import type { AdminApi, ApiError, Result } from './api.ts';
import { decodeMeta, encodeMeta, PLACEHOLDER_META } from './meta.ts';
import type { ChatMeta } from './meta.ts';
import type { BuiltYear } from './years.ts';

export type OpsError = ApiError | 'broken';
export interface OpenChat { summary: ChatSummary; dataKey: CryptoKey; meta: ChatMeta | null }
type R<T> = Promise<Result<T, OpsError>>;

const fail = (error: OpsError): { ok: false; error: OpsError } => ({ ok: false, error });
const done: Result<void, OpsError> = { ok: true, value: undefined };

/** Maps a DecryptError to 'broken'; anything else is a bug and propagates. */
async function decrypting<T>(p: Promise<T>): Promise<Result<T, OpsError>> {
  try {
    return { ok: true, value: await p };
  } catch (e) {
    if (e instanceof DecryptError) return fail('broken');
    throw e;
  }
}

async function open(summary: ChatSummary, adminKey: CryptoKey): Promise<Result<OpenChat, OpsError>> {
  const key = await decrypting(unwrapDataKey(summary.adminWrappedKey, adminKey));
  if (!key.ok) return key;
  const meta = await decodeMeta(key.value, summary.id, summary.meta).catch((e: unknown) => {
    if (e instanceof DecryptError) return null; // e.g. the placeholder of a half-created chat
    throw e;
  });
  return { ok: true, value: { summary, dataKey: key.value, meta } };
}

export async function openChats(api: AdminApi, adminKey: CryptoKey): R<OpenChat[]> {
  const list = await api.listChats();
  if (!list.ok) return list;
  const chats: OpenChat[] = [];
  for (const s of list.value) {
    const c = await open(s, adminKey);
    if (!c.ok) return c;
    chats.push(c.value);
  }
  return { ok: true, value: chats };
}

export async function writeMeta(api: AdminApi, chat: OpenChat, meta: ChatMeta): R<OpenChat> {
  const blob = await encodeMeta(chat.dataKey, chat.summary.id, meta);
  const r = await api.putMeta(chat.summary.id, blob);
  return r.ok ? { ok: true, value: { ...chat, summary: { ...chat.summary, meta: blob }, meta } } : r;
}

export async function createChat(api: AdminApi, adminKey: CryptoKey, meta: ChatMeta): R<OpenChat> {
  const dataKey = await createDataKey();
  const passwordSalt = randomSalt();
  const { wrappingKey, authToken } = await deriveSecrets(meta.password, passwordSalt);
  const r = await api.createChat({
    meta: PLACEHOLDER_META, passwordSalt, authToken,
    wrappedKey: await wrapDataKey(dataKey, wrappingKey),
    adminWrappedKey: await wrapDataKey(dataKey, adminKey),
  });
  if (!r.ok) return r;
  return writeMeta(api, { summary: r.value, dataKey, meta: null }, meta);
}

/** Password first, then meta (decision 2): a failed meta write never loses the working password. */
export async function changePassword(api: AdminApi, chat: OpenChat, password: string, base: ChatMeta): R<OpenChat> {
  const passwordSalt = randomSalt();
  const { wrappingKey, authToken } = await deriveSecrets(password, passwordSalt);
  const wrappedKey = await wrapDataKey(chat.dataKey, wrappingKey);
  const r = await api.setPassword(chat.summary.id, { passwordSalt, authToken, wrappedKey });
  if (!r.ok) return r;
  return writeMeta(api, { ...chat, summary: { ...chat.summary, passwordSalt, wrappedKey } }, { ...base, password });
}

/** False when the password saved in the meta no longer unwraps the data key (a meta write failed after a password change). */
export async function passwordInSync(chat: OpenChat): Promise<boolean> {
  if (!chat.meta) return true; // the repair form handles it
  const { wrappingKey } = await deriveSecrets(chat.meta.password, chat.summary.passwordSalt);
  return (await decrypting(unwrapDataKey(chat.summary.wrappedKey, wrappingKey))).ok;
}

export async function loadYear(api: AdminApi, chat: OpenChat, year: number): R<YearStats> {
  const r = await api.getYear(chat.summary.id, year);
  if (!r.ok) return r;
  return decrypting(decryptJson<YearStats>(chat.dataKey, r.value.blob, blobAad(chat.summary.id, year)));
}

export async function uploadYear(api: AdminApi, chat: OpenChat, built: BuiltYear): R<void> {
  const blob = await encryptJson(chat.dataKey, built.stats, blobAad(chat.summary.id, built.year));
  return api.putYear(chat.summary.id, built.year, { blob, firstDate: built.firstDate, lastDate: built.lastDate, fullYear: built.fullYear });
}

/** A blank text removes the message. */
export async function setMessage(api: AdminApi, chat: OpenChat, year: number, text: string): R<void> {
  const y = chat.summary.years.find((c) => c.year === year);
  if (!y) return fail('not_found');
  const stats = await loadYear(api, chat, year);
  if (!stats.ok) return stats;
  const next: YearStats = { ...stats.value, message: text.trim() };
  if (!next.message) delete next.message;
  return uploadYear(api, chat, { year, stats: next, firstDate: y.firstDate, lastDate: y.lastDate, fullYear: y.fullYear });
}

/** A broken year gives no message, so that it can still be uploaded again. */
export async function storedMessage(api: AdminApi, chat: OpenChat, year: number): R<string | undefined> {
  if (!chat.summary.years.some((y) => y.year === year)) return { ok: true, value: undefined };
  const stats = await loadYear(api, chat, year);
  if (stats.ok) return { ok: true, value: stats.value.message };
  return stats.error === 'broken' ? { ok: true, value: undefined } : stats;
}

/** Changes one year's flag only, so it can be applied to whatever the chat has become meanwhile. */
export function withMusic(chat: OpenChat, year: number, present: boolean): OpenChat {
  const years = chat.summary.years.map((y) => {
    if (y.year !== year) return y;
    const next = { ...y };
    delete next.music;
    if (present) next.music = true;
    return next;
  });
  return { ...chat, summary: { ...chat.summary, years } };
}

export async function uploadMusic(api: AdminApi, chat: OpenChat, year: number, bytes: Uint8Array<ArrayBuffer>): R<void> {
  const data = await encryptBytes(chat.dataKey, bytes, musicAad(chat.summary.id, year));
  return api.putMusic(chat.summary.id, year, data);
}

export async function removeMusic(api: AdminApi, chat: OpenChat, year: number): R<void> {
  return api.deleteMusic(chat.summary.id, year);
}

export async function loadMusic(api: AdminApi, chat: OpenChat, year: number): R<Uint8Array<ArrayBuffer>> {
  const r = await api.getMusic(chat.summary.id, year);
  if (!r.ok) return r;
  return decrypting(decryptBytes(chat.dataKey, r.value, musicAad(chat.summary.id, year)));
}

/** The preview's music for a stored year, if it has any; a failed load is a silent preview. */
export function previewMusic(api: AdminApi, chat: OpenChat, year: number): (() => Promise<Uint8Array<ArrayBuffer> | undefined>) | undefined {
  if (!chat.summary.years.find((y) => y.year === year)?.music) return undefined;
  return async () => {
    const r = await loadMusic(api, chat, year);
    return r.ok ? r.value : undefined;
  };
}

export async function retitle(api: AdminApi, chat: OpenChat, title: string): R<OpenChat> {
  if (!chat.meta) return fail('broken');
  for (const y of chat.summary.years) {
    const stats = await loadYear(api, chat, y.year);
    if (!stats.ok) return stats;
    const r = await uploadYear(api, chat, { year: y.year, stats: { ...stats.value, title }, firstDate: y.firstDate, lastDate: y.lastDate, fullYear: y.fullYear });
    if (!r.ok) return r;
  }
  return writeMeta(api, chat, { ...chat.meta, title });
}

export async function revoke(api: AdminApi, chat: OpenChat): R<void> {
  const r = await api.revoke(chat.summary.id);
  return r.ok ? done : r;
}

export async function reissue(api: AdminApi, chat: OpenChat): R<string> {
  const r = await api.reissue(chat.summary.id);
  return r.ok ? { ok: true, value: r.value.slug } : r;
}
