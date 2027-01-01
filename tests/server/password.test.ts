import { describe, expect, it } from 'vitest';
import { hashAdminPassword, isAdminPasswordHash, verifyAdminPassword } from '../../src/server/password.ts';

describe('admin password hashing', () => {
  it('produces a well-formed scrypt hash', async () => {
    const h = await hashAdminPassword('s3cret Pw');
    expect(h).toMatch(/^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
    expect(isAdminPasswordHash(h)).toBe(true);
  });

  it('uses a random salt', async () => {
    expect(await hashAdminPassword('s3cret Pw')).not.toBe(await hashAdminPassword('s3cret Pw'));
  });

  it('verifies only the right password', async () => {
    const h = await hashAdminPassword('s3cret Pw');
    expect(await verifyAdminPassword('s3cret Pw', h)).toBe(true);
    expect(await verifyAdminPassword('s3cret pw', h)).toBe(false);
    expect(await verifyAdminPassword('', h)).toBe(false);
  });

  it('normalizes to NFC', async () => {
    const h = await hashAdminPassword('café');
    expect(await verifyAdminPassword('café', h)).toBe(true);
    expect(await verifyAdminPassword('café', h)).toBe(true);
  });

  it('rejects malformed hashes', () => {
    expect(isAdminPasswordHash('')).toBe(false);
    expect(isAdminPasswordHash('scrypt$1$8$1$x$y')).toBe(false);
    expect(isAdminPasswordHash('$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234')).toBe(false);
  });
});
