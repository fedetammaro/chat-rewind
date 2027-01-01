import { beforeAll, describe, expect, it } from 'vitest';
import { createDataKey, deriveSecrets, randomSalt, wrapDataKey } from '../../../src/core/crypto/envelope.ts';
import { deriveAdminKey } from '../../../src/web/admin/keys.ts';

const T = 30_000;
const salt = randomSalt();
let check: string;

beforeAll(async () => {
  check = await wrapDataKey(await createDataKey(), (await deriveSecrets('Passo Segreto Admin', salt)).wrappingKey);
}, T);

describe('deriveAdminKey', () => {
  it('unlocks with the right passphrase, ignoring case and spacing', async () => {
    expect((await deriveAdminKey('  passo SEGRETO admin ', salt, check)).ok).toBe(true);
  }, T);

  it('rejects a wrong passphrase', async () => {
    expect(await deriveAdminKey('altra frase', salt, check)).toEqual({ ok: false, error: 'wrong_passphrase' });
  }, T);

  it('accepts a first passphrase when the confirmation matches', async () => {
    expect((await deriveAdminKey('Nuova Frase', salt, undefined, ' nuova  frase')).ok).toBe(true);
  }, T);

  it('rejects a first passphrase when the confirmation differs', async () => {
    expect(await deriveAdminKey('Nuova Frase', salt, undefined, 'altra')).toEqual({ ok: false, error: 'mismatch' });
  }, T);

  it('rejects a blank passphrase', async () => {
    expect(await deriveAdminKey('   ', salt, check)).toEqual({ ok: false, error: 'empty' });
  });

  it('rejects a blank passphrase on first use', async () => {
    expect(await deriveAdminKey('   ', salt, undefined, '   ')).toEqual({ ok: false, error: 'empty' });
  });
});
