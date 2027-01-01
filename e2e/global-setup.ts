import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

interface Server { url: string; stop: () => Promise<void> }

async function start(dbPath: string, env: Record<string, string>): Promise<Server> {
  const port = await freePort();
  const child = spawn('node', ['src/server/main.ts'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, PORT: String(port), DB_PATH: dbPath, WEB_ROOT: resolve('dist/web'), ...env },
  });
  const exited = new Promise<void>((res) => { child.once('exit', () => res()); });
  await new Promise<void>((res, rej) => {
    child.once('exit', (code) => rej(new Error(`server exited early with code ${code}`)));
    child.stdout.on('data', (d: Buffer) => { if (d.toString().includes('listening')) res(); });
  });
  return { url: `http://127.0.0.1:${port}`, stop: () => { child.kill(); return exited; } };
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  const dir = mkdtempSync(join(tmpdir(), 'rewind-e2e-'));
  const running: Server[] = [];
  const teardown = async (): Promise<void> => {
    await Promise.all(running.map((s) => s.stop()));
    rmSync(dir, { recursive: true, force: true });
  };
  const ADMIN_PASSWORD_HASH = await hashAdminPassword(ADMIN_PASSWORD);
  const launch = async (db: string, language: string): Promise<Server> => {
    const server = await start(join(dir, db), { ADMIN_PASSWORD_HASH, APP_LANGUAGE: language });
    running.push(server);
    return server;
  };
  try {
    // An empty language is the default. The server stops before the copy, so that the database file is complete.
    const seeding = await launch('rewind.db', '');
    const chats = await seed(seeding.url, ADMIN_PASSWORD);
    await seeding.stop();
    copyFileSync(join(dir, 'rewind.db'), join(dir, 'english.db'));
    const [italian, english] = await Promise.all([launch('rewind.db', ''), launch('english.db', 'en')]);
    const state: State = { baseURL: italian.url, englishURL: english.url, chats };
    writeFileSync(STATE_PATH, JSON.stringify(state));
  } catch (err) {
    await teardown();
    throw err;
  }
  return teardown;
}
