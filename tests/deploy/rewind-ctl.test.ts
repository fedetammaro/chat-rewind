import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('deploy/pi/rewind-ctl.sh');
const SHA = 'e390d95e390d95e390d95e390d95e390d95e390d';
const OLD = 'aed2327aed2327aed2327aed2327aed2327aed23';

let dir: string;
let calls: string;

/** Stub `docker` and `git` that log their arguments; `git rev-parse origin/main` answers SHA; the salt check fails as many times as the `fails` file says. */
function stubs(): string {
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'docker'), `#!/bin/sh\necho "docker $*" >> "${calls}"\ncase "$*" in *"compose build"*) if [ -e "${dir}/build-fails" ]; then exit 1; fi;; *fetch*) n=$(cat "${dir}/fails" 2>/dev/null || echo 0); if [ "$n" -gt 0 ]; then echo $((n - 1)) > "${dir}/fails"; echo error; else echo 200; fi;; *Caddyfile*) printf 'a.example.com {\\n  reverse_proxy other:80\\n}\\nhttp://rewind.my-host.example.online {\\n  reverse_proxy rewind:3000\\n}\\n';; esac\n`);
  writeFileSync(join(bin, 'git'), `#!/bin/sh\necho "git $*" >> "${calls}"\ncase "$*" in *"rev-parse HEAD"*) echo ${OLD};; *rev-parse*) echo ${SHA};; *log*) echo "${SHA.slice(0, 7)} msg";; esac\n`);
  chmodSync(join(bin, 'docker'), 0o755);
  chmodSync(join(bin, 'git'), 0o755);
  return bin;
}

function run(command: string | undefined, extraEnv: Record<string, string> = {}): { code: number | null; out: string; err: string; calls: string[] } {
  const bin = stubs();
  const env: Record<string, string> = {
    PATH: `${bin}:/usr/bin:/bin`,
    HOME: dir,
    REWIND_COMPOSE_DIR: dir,
    REWIND_CLONE: join(dir, 'clone'),
    ...extraEnv,
  };
  if (command !== undefined) env.SSH_ORIGINAL_COMMAND = command;
  const r = spawnSync('bash', [SCRIPT], { env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr, calls: existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n') : [] };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rewind-ctl-'));
  calls = join(dir, 'calls.log');
  mkdirSync(join(dir, 'clone', 'data'), { recursive: true });
  writeFileSync(join(dir, 'clone', 'data', 'rewind.sqlite'), 'db');
});

describe('rewind-ctl', () => {
  it.each([
    ['no command', undefined],
    ['an unknown command', 'bash'],
    ['a shell trick', 'status; rm -rf ~'],
    ['logs with a non-number', 'logs abc'],
    ['logs over the cap', 'logs 501'],
    ['update without a sha', 'update'],
    ['update with a non-hex sha', 'update main'],
    ['update with a short sha', 'update e39'],
    ['an extra argument', 'status now'],
  ])('refuses %s and touches nothing', (_name, command) => {
    const r = run(command);
    expect(r.code).not.toBe(0);
    expect(r.err).toMatch(/usage|refused/i);
    expect(r.calls).toEqual([]);
  });

  it('logs passes the line count to compose', () => {
    const r = run('logs 50');
    expect(r.code).toBe(0);
    expect(r.calls).toEqual(['docker compose logs --no-color --tail 50 rewind']);
  });

  it('logs defaults to 100 lines', () => {
    expect(run('logs').calls).toEqual(['docker compose logs --no-color --tail 100 rewind']);
  });

  it('update refuses a sha that is not origin/main, before building or stopping anything', () => {
    const r = run('update abcdef1');
    expect(r.code).not.toBe(0);
    expect(r.err).toMatch(/origin\/main/);
    expect(r.calls.some((c) => c.startsWith('docker'))).toBe(false);
  });

  it('update builds before stopping, backs up while stopped, starts, then checks', () => {
    const r = run(`update ${SHA.slice(0, 7)}`);
    expect(r.code).toBe(0);
    const docker = r.calls.filter((c) => c.startsWith('docker'));
    expect(docker.slice(0, 3)).toEqual(['docker compose build rewind', 'docker compose stop rewind', 'docker compose up -d rewind']);
    expect(docker[3]).toMatch(/^docker exec chat-rewind node -e/);
    expect(r.calls).toContain(`git -C ${join(dir, 'clone')} merge --ff-only ${SHA}`);
    const backups = join(dir, 'backups', 'rewind');
    expect(existsSync(backups)).toBe(true);
  });

  const fetches = (r: { calls: string[] }): number => r.calls.filter((c) => c.includes('fetch(')).length;

  it('update waits for the restarted server before judging the check', () => {
    writeFileSync(join(dir, 'fails'), '2');
    const r = run(`update ${SHA.slice(0, 7)}`);
    expect(r.code).toBe(0);
    expect(r.out).toContain('salt check: 200');
    expect(fetches(r)).toBe(3);
  });

  it('update fails when the server never answers 200', () => {
    writeFileSync(join(dir, 'fails'), '999');
    const r = run(`update ${SHA.slice(0, 7)}`, { REWIND_CHECK_TRIES: '3' });
    expect(r.code).not.toBe(0);
    expect(r.err).toMatch(/not ready/);
    expect(fetches(r)).toBe(3);
  });

  it('check alone asks once and reports what it got', () => {
    writeFileSync(join(dir, 'fails'), '1');
    const r = run('check');
    expect(r.code).not.toBe(0);
    expect(r.out).toContain('salt check: error');
    expect(fetches(r)).toBe(1);
  });

  it('a failed build puts the clone back on the running commit and stops nothing', () => {
    writeFileSync(join(dir, 'build-fails'), '');
    const r = run(`update ${SHA.slice(0, 7)}`);
    expect(r.code).not.toBe(0);
    expect(r.err).toMatch(/build failed/);
    expect(r.calls).toContain(`git -C ${join(dir, 'clone')} reset --hard ${OLD}`);
    expect(r.calls.filter((c) => c.startsWith('docker'))).toEqual(['docker compose build rewind']);
  });

  it('config prints the service block and the Caddy block with every hostname hidden', () => {
    writeFileSync(join(dir, 'docker-compose.yml'), [
      'services:', '  other:', '    image: x', '  # ex clone', '  rewind:', '    build: ./clone', '    networks:', '      - web', '  next:', '    image: y', '',
    ].join('\n'));
    const r = run('config');
    expect(r.code).toBe(0);
    expect(r.out).toContain('  rewind:\n    build: ./clone\n    networks:\n      - web\n--- Caddyfile');
    expect(r.out).not.toMatch(/image: [xy]/);
    expect(r.out).toContain('http://<host> {');
    expect(r.out).toContain('reverse_proxy rewind:3000');
    expect(r.out).not.toMatch(/example/);
  });

  it('backup starts Rewind again even when the copy fails', () => {
    const db = join(dir, 'clone', 'data', 'rewind.sqlite');
    writeFileSync(db, '');
    chmodSync(db, 0o000);
    const r = run('backup');
    chmodSync(db, 0o644);
    expect(r.code).not.toBe(0);
    expect(r.calls).toEqual(['docker compose stop rewind', 'docker compose start rewind']);
  });

  it('update never starts the new version when the backup copy fails', () => {
    const db = join(dir, 'clone', 'data', 'rewind.sqlite');
    chmodSync(db, 0o000);
    const r = run(`update ${SHA.slice(0, 7)}`);
    chmodSync(db, 0o644);
    expect(r.code).not.toBe(0);
    expect(r.err).toMatch(/backup FAILED/);
    expect(r.err).toContain(`not updated: clone back on ${OLD.slice(0, 7)}`);
    expect(r.calls.filter((c) => c.startsWith('docker'))).toEqual(['docker compose build rewind', 'docker compose stop rewind', 'docker compose start rewind']);
    expect(r.calls).toContain(`git -C ${join(dir, 'clone')} reset --hard ${OLD}`);
  });
});
