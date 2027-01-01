import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../src/server/app.ts';
import type { Deps } from '../../src/server/app.ts';
import { hashAdminPassword } from '../../src/server/password.ts';
import { openStore } from '../../src/server/store.ts';

export const ADMIN_PASSWORD = 'admin-test-pw';
const adminHash = await hashAdminPassword(ADMIN_PASSWORD);

export function makeApp(overrides: Partial<Deps> = {}) {
  const clock = { now: 1_000_000 };
  const store = openStore(':memory:', () => clock.now);
  const webRoot = mkdtempSync(join(tmpdir(), 'rewind-web-'));
  for (const d of ['viewer', 'admin', 'assets']) mkdirSync(join(webRoot, d));
  writeFileSync(join(webRoot, 'viewer/index.html'), '<p>viewer</p>');
  writeFileSync(join(webRoot, 'admin/index.html'), '<p>admin</p>');
  writeFileSync(join(webRoot, 'assets/app.js'), 'console.log(1);');
  const app = createApp({ store, now: () => clock.now, adminPasswordHash: adminHash, webRoot, lang: 'it', ...overrides });
  return { app, store, clock, webRoot };
}

export async function adminCookie(app: ReturnType<typeof makeApp>['app']): Promise<string> {
  const res = await app.request('/api/admin/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: ADMIN_PASSWORD }),
  });
  return res.headers.get('set-cookie')!.split(';')[0]!;
}
