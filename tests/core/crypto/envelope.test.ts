import { describe, expect, it } from 'vitest';
import {
  CIPHER_OVERHEAD,
  DecryptError,
  PBKDF2_ITERATIONS,
  blobAad,
  createDataKey,
  decryptBytes,
  decryptJson,
  deriveSecrets,
  encryptBytes,
  encryptJson,
  hashAuthToken,
  musicAad,
  normalizePassword,
  randomSalt,
  unwrapDataKey,
  wrapDataKey,
} from '../../../src/core/crypto/envelope';

// PBKDF2 at 600k iterations is slow; give every test room.
const SLOW = 30_000;

describe('envelope crypto', () => {
  it('pins the iteration count', () => expect(PBKDF2_ITERATIONS).toBe(600_000));

  it('normalizes case and whitespace', () => {
    expect(normalizePassword('  Mela  Rossa \t')).toBe('mela rossa');
  });

  it('normalizes Unicode whitespace and composition', () => {
    expect(normalizePassword('a  b　c')).toBe('a b c');
    expect(normalizePassword('  x  ')).toBe('x');
    expect(normalizePassword('Café')).toBe(normalizePassword('Café'));
  });

  it('derives the same token for normalized-equal passwords and different ones per salt', async () => {
    const salt = randomSalt();
    const a = await deriveSecrets('Mela  rossa ', salt);
    const b = await deriveSecrets('mela rossa', salt);
    const c = await deriveSecrets('mela rossa', randomSalt());
    expect(a.authToken).toBe(b.authToken);
    expect(c.authToken).not.toBe(a.authToken);
  }, SLOW);

  it('produces a 16-byte salt as 22 base64url chars', () => {
    expect(randomSalt()).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it('hashes the auth token to 64 hex chars', async () => {
    expect(await hashAuthToken('abc')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('round-trips a blob through either wrapped copy of the data key', async () => {
    const dk = await createDataKey();
    const chatS = await deriveSecrets('uno due tre quattro', randomSalt());
    const adminS = await deriveSecrets('admin pass phrase', randomSalt());
    const blob = await encryptJson(dk, { hello: 'mondo 🎉' }, blobAad('slug', 2026));
    for (const s of [chatS, adminS]) {
      const k = await unwrapDataKey(await wrapDataKey(dk, s.wrappingKey), s.wrappingKey);
      expect(await decryptJson(k, blob, blobAad('slug', 2026))).toEqual({ hello: 'mondo 🎉' });
    }
  }, SLOW);

  it('returns an extractable key that can be re-wrapped under a new wrapping key', async () => {
    const dk = await createDataKey();
    const oldS = await deriveSecrets('vecchia', randomSalt());
    const newS = await deriveSecrets('nuova', randomSalt());
    const unwrapped = await unwrapDataKey(await wrapDataKey(dk, oldS.wrappingKey), oldS.wrappingKey);
    expect(unwrapped.extractable).toBe(true);
    const rewrapped = await wrapDataKey(unwrapped, newS.wrappingKey);
    const k = await unwrapDataKey(rewrapped, newS.wrappingKey);
    const blob = await encryptJson(dk, [1, 2], 'x');
    expect(await decryptJson(k, blob, 'x')).toEqual([1, 2]);
  }, SLOW);

  it('fails closed on wrong password, wrong aad and tampering', async () => {
    const dk = await createDataKey();
    const salt = randomSalt();
    const right = await deriveSecrets('giusta', salt);
    const wrong = await deriveSecrets('sbagliata', salt);
    await expect(unwrapDataKey(await wrapDataKey(dk, right.wrappingKey), wrong.wrappingKey)).rejects.toBeInstanceOf(DecryptError);
    const blob = await encryptJson(dk, { a: 1 }, blobAad('s', 2026));
    await expect(decryptJson(dk, blob, blobAad('s', 2027))).rejects.toBeInstanceOf(DecryptError);
    await expect(decryptJson(dk, blob, blobAad('other', 2026))).rejects.toBeInstanceOf(DecryptError);
    const tampered = blob.slice(0, -2) + (blob.endsWith('AA') ? 'AB' : 'AA');
    await expect(decryptJson(dk, tampered, blobAad('s', 2026))).rejects.toBeInstanceOf(DecryptError);
    await expect(decryptJson(dk, 'not base64!!', blobAad('s', 2026))).rejects.toBeInstanceOf(DecryptError);
  }, SLOW);

  it('rejects bad base64url characters and impossible lengths', async () => {
    const dk = await createDataKey();
    await expect(decryptJson(dk, 'ab+/', 'x')).rejects.toBeInstanceOf(DecryptError);
    await expect(decryptJson(dk, 'abc=', 'x')).rejects.toBeInstanceOf(DecryptError);
    await expect(decryptJson(dk, 'abcde', 'x')).rejects.toBeInstanceOf(DecryptError); // length % 4 === 1
    const s = await deriveSecrets('p', randomSalt());
    await expect(unwrapDataKey('a+b/', s.wrappingKey)).rejects.toBeInstanceOf(DecryptError);
  }, SLOW);

  it('emits unpadded base64url', async () => {
    const dk = await createDataKey();
    for (let i = 0; i < 8; i++) expect(await encryptJson(dk, 'x'.repeat(i), 'x')).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('rejects a blob shorter than IV plus tag', async () => {
    const dk = await createDataKey();
    await expect(decryptJson(dk, 'AAAAAAAAAAAAAAAAAAAAAAAA', 'x')).rejects.toBeInstanceOf(DecryptError); // 18 bytes
  });

  it('wraps non-JSON plaintext as DecryptError with the original cause', async () => {
    const dk = await createDataKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('x') }, dk, new TextEncoder().encode('{nope'),
    ));
    const bytes = new Uint8Array(iv.length + ct.length);
    bytes.set(iv); bytes.set(ct, iv.length);
    const blob = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const err = await decryptJson(dk, blob, 'x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DecryptError);
    expect((err as DecryptError).cause).toBeInstanceOf(SyntaxError);
  });

  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const bump = (b: string) => b.slice(0, -1) + ALPHA[ALPHA.indexOf(b.slice(-1)) + 1];

  it('rejects non-canonical base64url (nonzero discarded trailing bits)', async () => {
    const dk = await createDataKey();
    const aad = 'x';
    const b35 = await encryptJson(dk, 'xxxxx', aad); // 35 bytes -> 47 chars, 2 discarded bits
    expect(b35).toHaveLength(47);
    expect(await decryptJson(dk, b35, aad)).toBe('xxxxx');
    await expect(decryptJson(dk, bump(b35), aad)).rejects.toBeInstanceOf(DecryptError);
    const b34 = await encryptJson(dk, 'xxxx', aad); // 34 bytes -> 46 chars, 4 discarded bits
    expect(b34).toHaveLength(46);
    await expect(decryptJson(dk, bump(b34), aad)).rejects.toBeInstanceOf(DecryptError);
  });

  it('rejects a re-encoded blob with one flipped ciphertext bit', async () => {
    const dk = await createDataKey();
    const blob = await encryptJson(dk, { a: 'hello world' }, 'x');
    const bytes = Uint8Array.from(atob(blob.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    bytes[16] = (bytes[16] ?? 0) ^ 1;
    const flipped = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await expect(decryptJson(dk, flipped, 'x')).rejects.toBeInstanceOf(DecryptError);
  });

  it('round-trips a value larger than 200 KB', async () => {
    const dk = await createDataKey();
    const big = { text: 'y'.repeat(250_000) };
    expect(await decryptJson(dk, await encryptJson(dk, big, 'x'), 'x')).toEqual(big);
  });

  it('uses a fresh IV per encryption', async () => {
    const dk = await createDataKey();
    expect(await encryptJson(dk, 1, 'x')).not.toBe(await encryptJson(dk, 1, 'x'));
  });
});

describe('byte encryption', () => {
  const plain = new Uint8Array([0, 1, 2, 250, 255]);
  const aad = musicAad('c', 2026);

  it('names the music AAD', () => expect(aad).toBe('c|2026|music'));

  it('round-trips bytes, adding exactly the overhead', async () => {
    const dk = await createDataKey();
    const sealed = await encryptBytes(dk, plain, aad);
    expect(CIPHER_OVERHEAD).toBe(28);
    expect(sealed).toHaveLength(plain.length + CIPHER_OVERHEAD);
    expect(await decryptBytes(dk, sealed, aad)).toEqual(plain);
  });

  it('uses a fresh IV per encryption', async () => {
    const dk = await createDataKey();
    expect(await encryptBytes(dk, plain, aad)).not.toEqual(await encryptBytes(dk, plain, aad));
  });

  it('fails closed on wrong aad, tampering and short input', async () => {
    const dk = await createDataKey();
    const sealed = await encryptBytes(dk, plain, aad);
    await expect(decryptBytes(dk, sealed, musicAad('c', 2027))).rejects.toBeInstanceOf(DecryptError);
    const tampered = sealed.slice();
    tampered[14] = (tampered[14] ?? 0) ^ 1;
    await expect(decryptBytes(dk, tampered, aad)).rejects.toBeInstanceOf(DecryptError);
    await expect(decryptBytes(dk, sealed.slice(0, 27), aad)).rejects.toBeInstanceOf(DecryptError);
  });
});
