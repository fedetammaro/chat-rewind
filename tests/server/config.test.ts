import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/server/config.ts';
import { hashAdminPassword } from '../../src/server/password.ts';

const hash = await hashAdminPassword('config-test-pw');

describe('readConfig', () => {
  it('applies defaults', () => {
    expect(readConfig({ ADMIN_PASSWORD_HASH: hash })).toEqual({
      port: 3000, dbPath: '/data/rewind.sqlite', webRoot: 'dist/web', adminPasswordHash: hash,
    });
  });

  it('reads overrides', () => {
    const c = readConfig({ ADMIN_PASSWORD_HASH: hash, PORT: '8080', DB_PATH: '/x/y.sqlite', WEB_ROOT: 'w' });
    expect(c).toMatchObject({ port: 8080, dbPath: '/x/y.sqlite', webRoot: 'w' });
  });

  it('requires ADMIN_PASSWORD_HASH', () => {
    expect(() => readConfig({})).toThrow(/ADMIN_PASSWORD_HASH/);
  });

  it('rejects a malformed hash without echoing it', () => {
    const bad = 'not-a-valid-hash-SECRETVALUE';
    let msg = '';
    try { readConfig({ ADMIN_PASSWORD_HASH: bad }); } catch (e) { msg = (e as Error).message; }
    expect(msg).toMatch(/ADMIN_PASSWORD_HASH/);
    expect(msg).not.toContain(bad);
  });

  it.each(['0', '70000', 'abc', '', '80.5'])('rejects PORT=%j', (port) => {
    expect(() => readConfig({ ADMIN_PASSWORD_HASH: hash, PORT: port })).toThrow(/PORT/);
  });

  it('never leaks the hash in an error', () => {
    expect.assertions(1);
    try { readConfig({ ADMIN_PASSWORD_HASH: hash, PORT: 'abc' }); } catch (e) {
      expect((e as Error).message).not.toContain(hash);
    }
  });
});
