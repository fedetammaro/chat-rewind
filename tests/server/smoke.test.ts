import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hashAdminPassword } from '../../src/server/password.ts';

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

function start(env: Record<string, string>): ChildProcess {
  return spawn('node', ['src/server/main.ts'], { env: { PATH: process.env.PATH ?? '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
}

function collect(child: ChildProcess, stream: 'stdout' | 'stderr', until?: string): Promise<string> {
  return new Promise((resolve) => {
    let out = '';
    child[stream]!.on('data', (d: Buffer) => {
      out += d.toString();
      if (until && out.includes(until)) resolve(out);
    });
    child.on('close', () => resolve(out));
  });
}

describe('main.ts', () => {
  it('serves the salt endpoint and creates the DB file', async () => {
    const port = await freePort();
    const dbPath = join(mkdtempSync(join(tmpdir(), 'rewind-smoke-')), 'rewind.sqlite');
    const hash = await hashAdminPassword('smoke-pw');
    const child = start({ PORT: String(port), DB_PATH: dbPath, ADMIN_PASSWORD_HASH: hash });
    try {
      await collect(child, 'stdout', 'listening');
      const res = await fetch(`http://127.0.0.1:${port}/api/v/AAAAAAAAAAAAAAAAAAAAAA/salt`);
      expect(res.status).toBe(200);
    } finally {
      child.kill('SIGTERM');
      await new Promise((r) => child.once('close', r));
    }
    expect(existsSync(dbPath)).toBe(true);
  }, 20_000);

  it('exits cleanly on SIGTERM even while a request is still arriving', async () => {
    const port = await freePort();
    const dbPath = join(mkdtempSync(join(tmpdir(), 'rewind-smoke-')), 'rewind.sqlite');
    const child = start({ PORT: String(port), DB_PATH: dbPath, ADMIN_PASSWORD_HASH: await hashAdminPassword('smoke-pw') });
    await collect(child, 'stdout', 'listening');
    // A request whose headers never finish keeps the connection active, so close() alone waits on it.
    const socket = connect(port, '127.0.0.1');
    await new Promise((r) => socket.once('connect', r));
    socket.on('error', () => {}); // the server resets it on shutdown: expected here
    socket.write('GET /admin HTTP/1.1\r\nHost: x\r\n');
    await new Promise((r) => setTimeout(r, 100));
    const started = Date.now();
    child.kill('SIGTERM');
    const code = await Promise.race([
      new Promise((r) => child.once('close', r)),
      new Promise((r) => setTimeout(() => r('still running'), 6_000)),
    ]);
    socket.destroy();
    if (code === 'still running') child.kill('SIGKILL');
    expect(code).toBe(0);
    expect(Date.now() - started).toBeLessThan(6_000);
  }, 20_000);

  it('exits non-zero naming ADMIN_PASSWORD_HASH when it is missing', async () => {
    const child = start({ PORT: String(await freePort()), DB_PATH: join(mkdtempSync(join(tmpdir(), 'rewind-smoke-')), 'x.sqlite') });
    const err = collect(child, 'stderr');
    const code = await new Promise((r) => child.once('close', r));
    expect(code).not.toBe(0);
    expect(await err).toMatch(/ADMIN_PASSWORD_HASH/);
  }, 20_000);

  it('exits non-zero naming APP_LANGUAGE when it is not a supported language', async () => {
    const child = start({
      PORT: String(await freePort()), DB_PATH: join(mkdtempSync(join(tmpdir(), 'rewind-smoke-')), 'x.sqlite'),
      ADMIN_PASSWORD_HASH: await hashAdminPassword('smoke-pw'), APP_LANGUAGE: 'klingon',
    });
    const err = collect(child, 'stderr');
    const code = await new Promise((r) => child.once('close', r));
    expect(code).not.toBe(0);
    expect(await err).toMatch(/APP_LANGUAGE must be it or en/);
  }, 20_000);
});
