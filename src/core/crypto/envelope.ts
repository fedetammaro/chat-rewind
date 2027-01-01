export const PBKDF2_ITERATIONS = 600_000;

const IV_BYTES = 12;
const TAG_BYTES = 16;
const SALT_BYTES = 16;
export const CIPHER_OVERHEAD = IV_BYTES + TAG_BYTES;
const enc = new TextEncoder();

export class DecryptError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'DecryptError';
  }
}

export function normalizePassword(pw: string): string {
  return pw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function toB64u(bytes: Uint8Array): string {
  let bin = '';
  // Chunked: spreading a large array overflows the argument limit (JavaScriptCore caps near 65536).
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64u(s: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new DecryptError('Invalid base64url input');
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  // Reject non-canonical encodings: atob drops the trailing bits, so a tampered last char would still decode.
  const discarded = [0, 0, 4, 2][s.length % 4];
  if (discarded && ALPHABET.indexOf(s.charAt(s.length - 1)) & ((1 << discarded) - 1)) {
    throw new DecryptError('Non-canonical base64url input');
  }
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function randomSalt(): string {
  return toB64u(globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES)));
}

export async function deriveSecrets(
  password: string,
  salt: string,
): Promise<{ wrappingKey: CryptoKey; authToken: string }> {
  const { subtle } = globalThis.crypto;
  const base = await subtle.importKey('raw', enc.encode(normalizePassword(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64u(salt), iterations: PBKDF2_ITERATIONS }, base, 512),
  );
  const wrappingKey = await subtle.importKey('raw', bits.slice(0, 32), 'AES-KW', false, ['wrapKey', 'unwrapKey']);
  return { wrappingKey, authToken: toB64u(bits.slice(32)) };
}

export async function hashAuthToken(authToken: string): Promise<string> {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', enc.encode(authToken)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createDataKey(): Promise<CryptoKey> {
  return globalThis.crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapDataKey(dataKey: CryptoKey, wrappingKey: CryptoKey): Promise<string> {
  return toB64u(new Uint8Array(await globalThis.crypto.subtle.wrapKey('raw', dataKey, wrappingKey, 'AES-KW')));
}

export async function unwrapDataKey(wrapped: string, wrappingKey: CryptoKey): Promise<CryptoKey> {
  try {
    // Extractable on purpose: the admin re-wraps the key when resetting a chat password.
    return await globalThis.crypto.subtle.unwrapKey(
      'raw', fromB64u(wrapped), wrappingKey, 'AES-KW', { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'],
    );
  } catch (cause) {
    throw new DecryptError('Cannot unwrap data key', { cause });
  }
}

/** Returns IV ‖ ciphertext. */
export async function encryptBytes(
  dataKey: CryptoKey,
  plain: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ct = new Uint8Array(
    await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, dataKey, plain),
  );
  const out = new Uint8Array(IV_BYTES + ct.length);
  out.set(iv);
  out.set(ct, IV_BYTES);
  return out;
}

export async function decryptBytes(
  dataKey: CryptoKey,
  bytes: Uint8Array<ArrayBuffer>,
  aad: string,
): Promise<Uint8Array<ArrayBuffer>> {
  if (bytes.length < CIPHER_OVERHEAD) throw new DecryptError('Blob too short');
  try {
    return new Uint8Array(
      await globalThis.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: bytes.subarray(0, IV_BYTES), additionalData: enc.encode(aad) },
        dataKey,
        bytes.subarray(IV_BYTES),
      ),
    );
  } catch (cause) {
    throw new DecryptError('Cannot decrypt blob', { cause });
  }
}

export async function encryptJson(dataKey: CryptoKey, value: unknown, aad: string): Promise<string> {
  return toB64u(await encryptBytes(dataKey, enc.encode(JSON.stringify(value)), aad));
}

export async function decryptJson<T>(dataKey: CryptoKey, blob: string, aad: string): Promise<T> {
  const plain = await decryptBytes(dataKey, fromB64u(blob), aad);
  try {
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch (cause) {
    throw new DecryptError('Decrypted blob is not valid JSON', { cause });
  }
}

/** `chatId` is the stable internal chat id, not the public slug. */
export function blobAad(chatId: string, year: number): string {
  return `${chatId}|${year}`;
}

export function musicAad(chatId: string, year: number): string {
  return `${chatId}|${year}|music`;
}
