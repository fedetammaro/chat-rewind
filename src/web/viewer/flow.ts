import type * as Envelope from '../../core/crypto/envelope.ts';
import { DecryptError } from '../../core/crypto/envelope.ts';
import type { YearStats } from '../../core/stats/types.ts';

export type ViewerError = 'invalid' | 'rate_limited' | 'network' | 'expired' | 'broken';
export interface YearInfo { year: number; firstDate: string; lastDate: string; fullYear: boolean; music?: true }
export interface Unlocked { chatId: string; dataKey: CryptoKey; years: YearInfo[] }
export interface FlowDeps {
  fetch: typeof fetch;
  crypto: Pick<typeof Envelope, 'deriveSecrets' | 'unwrapDataKey' | 'decryptJson' | 'blobAad' | 'decryptBytes' | 'musicAad'>;
}
export type Result<T> = { ok: true; value: T } | { ok: false; error: ViewerError };

const fail = (error: ViewerError): { ok: false; error: ViewerError } => ({ ok: false, error });

export function slugFromPath(pathname: string): string {
  return /^\/r\/([^/]*)/.exec(pathname)?.[1] ?? '';
}

// A fetch rejection or a body that fails to read is a network failure; a 200 whose body is not the expected JSON is a broken link.
async function request(deps: FlowDeps, url: string, init?: RequestInit): Promise<{ status: number; body: unknown } | 'network'> {
  try {
    const res = await deps.fetch(url, init);
    const body: unknown = res.ok ? await res.json().catch((e: unknown) => { if (e instanceof SyntaxError) return undefined; throw e; }) : undefined;
    return { status: res.status, body };
  } catch {
    return 'network';
  }
}

export async function unlock(slug: string, password: string, deps: FlowDeps): Promise<Result<Unlocked>> {
  const base = `/api/v/${slug}`;
  const saltRes = await request(deps, `${base}/salt`);
  if (saltRes === 'network' || saltRes.status !== 200) return fail('network');
  const salt = (saltRes.body as { salt?: unknown } | undefined)?.salt;
  if (typeof salt !== 'string') return fail('broken');

  const { wrappingKey, authToken } = await deps.crypto.deriveSecrets(password, salt);
  const res = await request(deps, `${base}/unlock`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ authToken }),
  });
  if (res === 'network') return fail('network');
  if (res.status === 400 || res.status === 401) return fail('invalid');
  if (res.status === 429) return fail('rate_limited');
  if (res.status !== 200) return fail('network');

  const b = res.body as { chatId?: unknown; wrappedKey?: unknown; years?: unknown } | undefined;
  if (typeof b?.chatId !== 'string' || typeof b.wrappedKey !== 'string' || !Array.isArray(b.years)) return fail('broken');
  try {
    const dataKey = await deps.crypto.unwrapDataKey(b.wrappedKey, wrappingKey);
    const years = [...(b.years as YearInfo[])].sort((a, c) => c.year - a.year);
    return { ok: true, value: { chatId: b.chatId, dataKey, years } };
  } catch (e) {
    if (e instanceof DecryptError) return fail('broken');
    throw e;
  }
}

export async function loadYear(slug: string, u: Unlocked, year: number, deps: FlowDeps): Promise<Result<YearStats>> {
  const res = await request(deps, `/api/v/${slug}/years/${year}`);
  if (res === 'network') return fail('network');
  if (res.status === 401) return fail('expired');
  if (res.status === 404) return fail('broken');
  if (res.status !== 200) return fail('network');
  const blob = (res.body as { blob?: unknown } | undefined)?.blob;
  if (typeof blob !== 'string') return fail('broken');
  try {
    return { ok: true, value: await deps.crypto.decryptJson<YearStats>(u.dataKey, blob, deps.crypto.blobAad(u.chatId, year)) };
  } catch (e) {
    if (e instanceof DecryptError) return fail('broken');
    throw e;
  }
}

/** Music is optional: any failure means none, and is not logged since its cause may carry key material. */
export async function loadMusic(slug: string, u: Unlocked, year: number, deps: FlowDeps, signal?: AbortSignal): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    const res = await deps.fetch(`/api/v/${slug}/years/${year}/music`, { signal });
    if (!res.ok) return undefined;
    return await deps.crypto.decryptBytes(u.dataKey, new Uint8Array(await res.arrayBuffer()), deps.crypto.musicAad(u.chatId, year));
  } catch {
    return undefined;
  }
}
