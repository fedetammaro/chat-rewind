import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';

const B64U = /^[A-Za-z0-9_-]*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isB64u(s: unknown, min: number, max: number): s is string {
  return typeof s === 'string' && s.length >= min && s.length <= max && B64U.test(s);
}

export const isSlug = (s: unknown): s is string => isB64u(s, 22, 22);
export const isAuthToken = (s: unknown): s is string => isB64u(s, 43, 43);
export const isSalt = (s: unknown): s is string => isB64u(s, 22, 22);
// AES-KW wraps a 32-byte key into 40 bytes = 54 base64url chars
export const isWrappedKey = (s: unknown): s is string => isB64u(s, 54, 54);

export function parseYear(s: string): number | undefined {
  if (!/^\d{4}$/.test(s)) return undefined;
  const y = Number(s);
  return y >= 1970 ? y : undefined;
}

function validDate(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export function isCoverage(year: number, first: unknown, last: unknown): boolean {
  return validDate(first) && validDate(last) && first.startsWith(`${year}-`) && last.startsWith(`${year}-`) && first <= last;
}

export const limitBody = (maxSize: number) => bodyLimit({ maxSize, onError: (c) => c.json({ error: 'too_large' }, 413) });

export const mediaType = (c: Context) => c.req.header('content-type')?.split(';')[0]!.trim().toLowerCase();

/** Sends stored ciphertext as is. */
export function octets(c: Context, data: Uint8Array): Response {
  // node:sqlite blobs are never backed by a SharedArrayBuffer, which is all the cast rules out.
  return c.body(data as Uint8Array<ArrayBuffer>, 200, { 'Content-Type': 'application/octet-stream' });
}

export async function readJson(c: Context): Promise<Record<string, unknown> | undefined> {
  if (mediaType(c) !== 'application/json') return undefined;
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return undefined; // malformed JSON is reported by the caller as bad_request
  }
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : undefined;
}
