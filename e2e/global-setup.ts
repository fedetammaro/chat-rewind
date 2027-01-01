import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hashAdminPassword } from '../src/server/password.ts';
import { ADMIN_PASSWORD, STATE_PATH } from './fixtures.ts';
import type { State } from './fixtures.ts';
import { seed } from './seed.ts';

function freePort(): Promise<number> {
  return new Promise((res, rej) => {
    const srv = createServer();
    srv.once('error', rej);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => res(port));
    });
  });
}

export default async function globalSetup(): Promise<() => void> {
  const port = await freePort();
  const dir = mkdtempSync(join(tmpdir(), 'rewind-e2e-'));
  const child = spawn('node', ['src/server/main.ts'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: {
      ...process.env, PORT: String(port), DB_PATH: join(dir, 'rewind.db'),
      WEB_ROOT: resolve('dist/web'), ADMIN_PASSWORD_HASH: await hashAdminPassword(ADMIN_PASSWORD),
    },
  });
  const teardown = (): void => { child.kill(); rmSync(dir, { recursive: true, force: true }); };
  try {
    await new Promise<void>((res, rej) => {
      child.once('exit', (code) => rej(new Error(`server exited early with code ${code}`)));
      child.stdout.on('data', (d: Buffer) => { if (d.toString().includes('listening')) res(); });
    });
    const baseURL = `http://127.0.0.1:${port}`;
    const state: State = { baseURL, chats: await seed(baseURL, ADMIN_PASSWORD) };
    writeFileSync(STATE_PATH, JSON.stringify(state));
  } catch (err) {
    teardown();
    throw err;
  }
  return teardown;
}
