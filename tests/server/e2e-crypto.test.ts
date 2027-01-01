import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  blobAad, createDataKey, decryptJson, deriveSecrets, encryptJson, randomSalt, unwrapDataKey, wrapDataKey,
} from '../../src/core/crypto/envelope.ts';
import { openStore } from '../../src/server/store.ts';
import { ADMIN_PASSWORD, makeApp } from './helpers.ts';

const JSON_H = { 'Content-Type': 'application/json' };
const ADMIN_PASSPHRASE = 'Passo Segreto Admin';
const CHAT_PASSWORD = 'mela rossa gatto luna';

describe('end-to-end crypto round trip', () => {
  it('lets admin and viewer decrypt while the database holds no plaintext', async () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), 'rewind-e2e-')), 'rewind.db');
    const store = openStore(dbPath, () => 1_000_000);
    const { app: real } = makeApp({ store });

    // Admin client
    const login = await real.request('/api/admin/login', { method: 'POST', headers: JSON_H, body: JSON.stringify({ password: ADMIN_PASSWORD }) });
    const cookie = login.headers.get('set-cookie')!.split(';')[0]!;
    const admin = (method: string, path: string, body?: unknown) =>
      real.request(`/api/admin${path}`, { method, headers: { ...JSON_H, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });

    const { adminSalt } = await (await admin('GET', '/settings')).json() as { adminSalt: string };
    const adminKeys = await deriveSecrets(ADMIN_PASSPHRASE, adminSalt);
    const passwordSalt = randomSalt();
    const chatKeys = await deriveSecrets(CHAT_PASSWORD, passwordSalt);
    const dataKey = await createDataKey();

    const created = await admin('POST', '/chats', {
      meta: 'cGxhY2Vob2xkZXI', passwordSalt, authToken: chatKeys.authToken,
      wrappedKey: await wrapDataKey(dataKey, chatKeys.wrappingKey),
      adminWrappedKey: await wrapDataKey(dataKey, adminKeys.wrappingKey),
    });
    expect(created.status).toBe(201);
    const { chat } = await created.json() as { chat: { id: string; slug: string } };

    const meta = await encryptJson(dataKey, { title: 'Marco Rossi' }, `${chat.id}|meta`);
    expect((await admin('PUT', `/chats/${chat.id}/meta`, { meta })).status).toBe(204);
    const original = { quote: 'ci vediamo al bar Calcetto' };
    const blob = await encryptJson(dataKey, original, blobAad(chat.id, 2026));
    const put = await admin('PUT', `/chats/${chat.id}/years/2026`, { blob, firstDate: '2026-01-01', lastDate: '2026-12-31', fullYear: true });
    expect(put.status).toBe(204);

    // Viewer client
    const { salt } = await (await real.request(`/api/v/${chat.slug}/salt`)).json() as { salt: string };
    const viewerKeys = await deriveSecrets(CHAT_PASSWORD, salt);
    const unlock = await real.request(`/api/v/${chat.slug}/unlock`, {
      method: 'POST', headers: JSON_H, body: JSON.stringify({ authToken: viewerKeys.authToken }),
    });
    expect(unlock.status).toBe(200);
    const viewerCookie = unlock.headers.get('set-cookie')!.split(';')[0]!;
    const unlocked = await unlock.json() as { chatId: string; wrappedKey: string };
    expect(unlocked.chatId).toBe(chat.id);
    const year = await (await real.request(`/api/v/${chat.slug}/years/2026`, { headers: { Cookie: viewerCookie } })).json() as { blob: string };
    const viewerKey = await unwrapDataKey(unlocked.wrappedKey, viewerKeys.wrappingKey);
    expect(await decryptJson(viewerKey, year.blob, blobAad(unlocked.chatId, 2026))).toEqual(original);

    // Admin reads the same blob through adminWrappedKey
    const listed = await (await admin('GET', '/chats')).json() as { chats: { id: string; adminWrappedKey: string; meta: string }[] };
    const summary = listed.chats.find((c) => c.id === chat.id)!;
    const adminKey = await unwrapDataKey(summary.adminWrappedKey, adminKeys.wrappingKey);
    const adminBlob = await (await admin('GET', `/chats/${chat.id}/years/2026`)).json() as { blob: string };
    expect(await decryptJson(adminKey, adminBlob.blob, blobAad(chat.id, 2026))).toEqual(original);
    expect(await decryptJson(adminKey, summary.meta, `${chat.id}|meta`)).toEqual({ title: 'Marco Rossi' });

    // Nothing readable on disk
    store.close();
    const files = [dbPath, `${dbPath}-wal`].filter((p) => existsSync(p));
    const forbidden = ['Marco Rossi', 'Calcetto', 'mela rossa', 'Passo Segreto', viewerKeys.authToken];
    for (const f of files) {
      const bytes = readFileSync(f).toString('latin1');
      for (const s of forbidden) expect(bytes.includes(s), `${f} contains ${s}`).toBe(false);
    }
  }, 60_000);
});
