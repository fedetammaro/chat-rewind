import { DecryptError, deriveSecrets, normalizePassword, unwrapDataKey } from '../../core/crypto/envelope.ts';

export type UnlockError = 'empty' | 'mismatch' | 'wrong_passphrase';

/** `check` is any chat's `adminWrappedKey`, or undefined when no chat exists yet (first use: `confirm` must match). */
export async function deriveAdminKey(
  passphrase: string, adminSalt: string, check: string | undefined, confirm?: string,
): Promise<{ ok: true; key: CryptoKey } | { ok: false; error: UnlockError }> {
  if (normalizePassword(passphrase) === '') return { ok: false, error: 'empty' };
  if (check === undefined && normalizePassword(confirm ?? '') !== normalizePassword(passphrase)) {
    return { ok: false, error: 'mismatch' };
  }
  const { wrappingKey } = await deriveSecrets(passphrase, adminSalt);
  if (check === undefined) return { ok: true, key: wrappingKey };
  try {
    await unwrapDataKey(check, wrappingKey);
  } catch (e) {
    if (e instanceof DecryptError) return { ok: false, error: 'wrong_passphrase' };
    throw e;
  }
  return { ok: true, key: wrappingKey };
}
