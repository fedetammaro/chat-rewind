import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import { newSlug, openStore } from '../../src/server/store.ts';
import type { NewChat } from '../../src/server/store.ts';

const chat: NewChat = { meta: 'm', passwordSalt: 'ps', verifier: 'v', wrappedKey: 'wk', adminWrappedKey: 'awk' };
const year = { blob: 'b1', firstDate: '2024-01-01', lastDate: '2024-12-31', fullYear: true };

function mem(start = 1000) {
  let t = start;
  const store = openStore(':memory:', () => t);
  return { store, tick: (n: number) => (t += n) };
}

describe('newSlug', () => {
  it('is 22 base64url chars and unique', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const s = newSlug();
      expect(s).toMatch(/^[A-Za-z0-9_-]{22}$/);
      seen.add(s);
    }
    expect(seen.size).toBe(1000);
  });
});

describe('store', () => {
  it('creates and fetches chats', () => {
    const { store } = mem();
    const c = store.createChat(chat);
    expect(c.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(c.slug).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(c.createdAt).toBe(1000);
    expect(c.revokedAt).toBeNull();
    expect(store.chatById(c.id)).toEqual(c);
    expect(store.chatBySlug(c.slug)).toEqual(c);
    expect(store.chatById('nope')).toBeUndefined();
  });

  it('lists chats newest first without verifier, with years and views', () => {
    const { store, tick } = mem();
    const a = store.createChat(chat);
    tick(10);
    const b = store.createChat(chat);
    store.putYear(a.id, 2025, year);
    store.putYear(a.id, 2023, year);
    tick(5);
    store.recordView(a.id, 2023);
    tick(5);
    store.recordView(a.id, 2025);
    const [first, second] = store.listChats();
    expect(first?.id).toBe(b.id);
    expect(first).toMatchObject({ views: 0, lastViewedAt: null, years: [] });
    expect('verifier' in (second as object)).toBe(false);
    expect(second?.years.map((y) => y.year)).toEqual([2023, 2025]);
    expect(second).toMatchObject({ views: 2, lastViewedAt: 1020 });
  });

  it('replaces a year on second put and round-trips fullYear', () => {
    const { store, tick } = mem();
    const c = store.createChat(chat);
    expect(store.putYear(c.id, 2024, year)).toBe(true);
    tick(7);
    store.putYear(c.id, 2024, { blob: 'b2', firstDate: '2024-02-01', lastDate: '2024-03-01', fullYear: false });
    expect(store.getYearBlob(c.id, 2024)).toBe('b2');
    expect(store.years(c.id)).toEqual([
      { year: 2024, firstDate: '2024-02-01', lastDate: '2024-03-01', fullYear: false, uploadedAt: 1007 },
    ]);
    expect(store.getYearBlob(c.id, 1999)).toBeUndefined();
    expect(store.putYear('nope', 2024, year)).toBe(false);
  });

  it('revokes and reissues', () => {
    const { store, tick } = mem();
    const c = store.createChat(chat);
    tick(3);
    expect(store.revoke(c.id)).toBe(true);
    expect(store.chatById(c.id)?.revokedAt).toBe(1003);
    expect(store.chatBySlug(c.slug)?.revokedAt).toBe(1003);
    const s = store.reissue(c.id);
    expect(s).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(s).not.toBe(c.slug);
    expect(store.chatBySlug(c.slug)).toBeUndefined();
    expect(store.chatById(c.id)).toMatchObject({ slug: s, revokedAt: null });
  });

  it('updates meta and password', () => {
    const { store } = mem();
    const c = store.createChat(chat);
    expect(store.updateMeta(c.id, 'm2')).toBe(true);
    expect(store.setPassword(c.id, { passwordSalt: 's2', verifier: 'v2', wrappedKey: 'w2' })).toBe(true);
    expect(store.chatById(c.id)).toMatchObject({ meta: 'm2', passwordSalt: 's2', verifier: 'v2', wrappedKey: 'w2' });
  });

  it('reports unknown ids', () => {
    const { store } = mem();
    expect(store.updateMeta('x', 'm')).toBe(false);
    expect(store.setPassword('x', { passwordSalt: 'a', verifier: 'b', wrappedKey: 'c' })).toBe(false);
    expect(store.revoke('x')).toBe(false);
    expect(store.reissue('x')).toBeUndefined();
  });

  it('persists settings and data across reopen', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'store-'));
    try {
      const path = join(dir, 'db.sqlite');
      const s1 = openStore(path, () => 1);
      const salt = s1.adminSalt();
      const fake = s1.fakeSaltSecret();
      const c = s1.createChat(chat);
      s1.close();
      const s2 = openStore(path, () => 2);
      expect(s2.adminSalt()).toBe(salt);
      expect(s2.fakeSaltSecret()).toBe(fake);
      expect(s2.chatById(c.id)).toEqual(c);
      expect(Buffer.from(fake, 'base64url').length).toBeGreaterThanOrEqual(32);
      s2.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('store music', () => {
  const song = new Uint8Array([1, 2, 3]);
  const withYear = () => {
    const { store } = mem();
    const c = store.createChat(chat);
    store.putYear(c.id, 2024, year);
    return { store, id: c.id };
  };

  it('round-trips, replaces and flags the year', () => {
    const { store, id } = withYear();
    expect(store.getMusic(id, 2024)).toBeUndefined();
    expect('music' in (store.years(id)[0] as object)).toBe(false);
    expect(store.putMusic(id, 2024, song)).toBe(true);
    expect(store.getMusic(id, 2024)).toEqual(song);
    expect(store.putMusic(id, 2024, new Uint8Array([9]))).toBe(true);
    expect(store.getMusic(id, 2024)).toEqual(new Uint8Array([9]));
    expect(store.years(id)[0]?.music).toBe(true);
    expect(store.listChats()[0]?.years[0]?.music).toBe(true);
  });

  it('refuses an unknown chat or a year not uploaded', () => {
    const { store, id } = withYear();
    expect(store.putMusic('nope', 2024, song)).toBe(false);
    expect(store.putMusic(id, 2023, song)).toBe(false);
    expect(store.getMusic(id, 2023)).toBeUndefined();
  });

  it('deletes once and drops the flag', () => {
    const { store, id } = withYear();
    store.putMusic(id, 2024, song);
    expect(store.deleteMusic(id, 2024)).toBe(true);
    expect(store.deleteMusic(id, 2024)).toBe(false);
    expect(store.getMusic(id, 2024)).toBeUndefined();
    expect('music' in (store.years(id)[0] as object)).toBe(false);
  });

  it('putYear keeps the music', () => {
    const { store, id } = withYear();
    store.putMusic(id, 2024, song);
    store.putYear(id, 2024, { ...year, blob: 'b2' });
    expect(store.getMusic(id, 2024)).toEqual(song);
    expect(store.years(id)[0]?.music).toBe(true);
  });
});

describe('schema migration', () => {
  const V1 = `
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE chats (
  id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, meta TEXT NOT NULL, password_salt TEXT NOT NULL,
  verifier TEXT NOT NULL, wrapped_key TEXT NOT NULL, admin_wrapped_key TEXT NOT NULL,
  created_at INTEGER NOT NULL, revoked_at INTEGER
);
CREATE TABLE chat_years (
  chat_id TEXT NOT NULL REFERENCES chats(id), year INTEGER NOT NULL, blob TEXT NOT NULL,
  first_date TEXT NOT NULL, last_date TEXT NOT NULL, full_year INTEGER NOT NULL, uploaded_at INTEGER NOT NULL,
  PRIMARY KEY (chat_id, year)
);
CREATE TABLE views (
  id INTEGER PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id), year INTEGER NOT NULL, viewed_at INTEGER NOT NULL
);
INSERT INTO chats VALUES ('c1', 's1', 'm', 'ps', 'v', 'wk', 'awk', 1, NULL);
INSERT INTO chat_years VALUES ('c1', 2024, 'b1', '2024-01-01', '2024-12-31', 1, 2);
PRAGMA user_version = 1;
`;

  async function withDb(sql: string, run: (path: string) => void) {
    const dir = await mkdtemp(join(tmpdir(), 'store-'));
    try {
      const path = join(dir, 'db.sqlite');
      const db = new DatabaseSync(path);
      db.exec(sql);
      db.close();
      run(path);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  const userVersion = (path: string) => {
    const db = new DatabaseSync(path);
    const v = db.prepare('PRAGMA user_version').get()?.user_version;
    db.close();
    return v;
  };

  it('migrates a version 1 database', () =>
    withDb(V1, (path) => {
      const s1 = openStore(path, () => 3);
      expect(s1.chatById('c1')?.slug).toBe('s1');
      expect(s1.getYearBlob('c1', 2024)).toBe('b1');
      expect(s1.putMusic('c1', 2024, new Uint8Array([7]))).toBe(true);
      s1.close();
      expect(userVersion(path)).toBe(2);
      const s2 = openStore(path, () => 4);
      expect(s2.getMusic('c1', 2024)).toEqual(new Uint8Array([7]));
      s2.close();
    }));

  it('leaves a valid version 1 database when the migration fails', () =>
    withDb(V1, (path) => {
      // Fail on the last statement, so chat_music has already been created and only a rollback can remove it.
      const exec = DatabaseSync.prototype.exec;
      const spy = vi.spyOn(DatabaseSync.prototype, 'exec').mockImplementation(function (this: DatabaseSync, sql) {
        if (sql === 'PRAGMA user_version = 2') throw new Error('disk full');
        exec.call(this, sql);
      });
      try {
        expect(() => openStore(path, () => 3)).toThrow('disk full');
      } finally {
        spy.mockRestore();
      }
      expect(userVersion(path)).toBe(1);
      const db = new DatabaseSync(path);
      expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'chat_music'").get()).toBeUndefined();
      expect(db.prepare('SELECT blob FROM chat_years').get()?.blob).toBe('b1');
      db.close();
      openStore(path, () => 4).close();
      expect(userVersion(path)).toBe(2);
    }));

  it('refuses a newer database', () =>
    withDb('PRAGMA user_version = 3', (path) => {
      expect(() => openStore(path, () => 1)).toThrow('Unsupported database schema version 3');
    }));
});
