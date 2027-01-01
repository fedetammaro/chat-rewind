import { describe, expect, it } from 'vitest';
import { createDataKey, DecryptError, encryptJson } from '../../../src/core/crypto/envelope.ts';
import { decodeMeta, encodeMeta, metaAad, PLACEHOLDER_META } from '../../../src/web/admin/meta.ts';
import type { ChatMeta } from '../../../src/web/admin/meta.ts';

const meta: ChatMeta = { v: 1, title: 'Marco', app: 'whatsapp', kind: 'private', password: 'mela rossa gatto luna', names: { Tu: 'Federico' } };

describe('chat meta', () => {
  it('round-trips', async () => {
    const key = await createDataKey();
    expect(await decodeMeta(key, 'c1', await encodeMeta(key, 'c1', meta))).toEqual(meta);
  });

  it('binds the blob to the chat id', async () => {
    const key = await createDataKey();
    await expect(decodeMeta(key, 'c2', await encodeMeta(key, 'c1', meta))).rejects.toBeInstanceOf(DecryptError);
  });

  it.each([
    ['wrong version', { ...meta, v: 2 }],
    ['wrong kind', { ...meta, kind: 'x' }],
    ['wrong app', { ...meta, app: 'signal' }],
    ['non-string name', { ...meta, names: { Tu: 1 } }],
    ['missing title', { ...meta, title: undefined }],
    ['array names', { ...meta, names: [] }],
    ['null', null],
  ])('rejects a wrong shape: %s', async (_n, value) => {
    const key = await createDataKey();
    await expect(decodeMeta(key, 'c1', await encryptJson(key, value, metaAad('c1')))).rejects.toBeInstanceOf(DecryptError);
  });

  it('rejects the placeholder', async () => {
    await expect(decodeMeta(await createDataKey(), 'c1', PLACEHOLDER_META)).rejects.toBeInstanceOf(DecryptError);
  });
});
