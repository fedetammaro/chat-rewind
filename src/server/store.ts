import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { randomSalt } from '../core/crypto/envelope.ts';

export interface YearInfo { year: number; firstDate: string; lastDate: string; fullYear: boolean; uploadedAt: number; music?: true }
export interface ChatRow {
  id: string; slug: string; meta: string; passwordSalt: string; verifier: string;
  wrappedKey: string; adminWrappedKey: string; createdAt: number; revokedAt: number | null;
}
export interface ChatSummary extends Omit<ChatRow, 'verifier'> { years: YearInfo[]; views: number; lastViewedAt: number | null }
export interface NewChat { meta: string; passwordSalt: string; verifier: string; wrappedKey: string; adminWrappedKey: string }
export interface Store {
  adminSalt(): string;
  fakeSaltSecret(): string;
  createChat(c: NewChat): ChatRow;
  chatById(id: string): ChatRow | undefined;
  chatBySlug(slug: string): ChatRow | undefined;
  listChats(): ChatSummary[];
  updateMeta(id: string, meta: string): boolean;
  setPassword(id: string, p: { passwordSalt: string; verifier: string; wrappedKey: string }): boolean;
  revoke(id: string): boolean;
  reissue(id: string): string | undefined;
  putYear(chatId: string, year: number, y: { blob: string; firstDate: string; lastDate: string; fullYear: boolean }): boolean;
  getYearBlob(chatId: string, year: number): string | undefined;
  years(chatId: string): YearInfo[];
  putMusic(chatId: string, year: number, data: Uint8Array): boolean;
  getMusic(chatId: string, year: number): Uint8Array | undefined;
  deleteMusic(chatId: string, year: number): boolean;
  recordView(chatId: string, year: number): void;
  close(): void;
}

export function newSlug(): string {
  return randomBytes(16).toString('base64url');
}

const SCHEMA_V1 = `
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
`;

// References chats, not chat_years: putYear's INSERT OR REPLACE deletes the year row first.
const SCHEMA_V2 = `
CREATE TABLE chat_music (
  chat_id TEXT NOT NULL REFERENCES chats(id), year INTEGER NOT NULL, data BLOB NOT NULL,
  PRIMARY KEY (chat_id, year)
);
`;

type Row = Record<string, unknown>;

function toChat(r: Row): ChatRow {
  return {
    id: r.id as string, slug: r.slug as string, meta: r.meta as string,
    passwordSalt: r.password_salt as string, verifier: r.verifier as string,
    wrappedKey: r.wrapped_key as string, adminWrappedKey: r.admin_wrapped_key as string,
    createdAt: r.created_at as number, revokedAt: r.revoked_at as number | null,
  };
}

function toYear(r: Row): YearInfo {
  return {
    year: r.year as number, firstDate: r.first_date as string, lastDate: r.last_date as string,
    fullYear: r.full_year === 1, uploadedAt: r.uploaded_at as number,
    ...(r.music === 1 && { music: true as const }),
  };
}

export function openStore(path: string, now: () => number): Store {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  if (version === 0 || version === 1) {
    try {
      db.exec('BEGIN');
      if (version === 0) db.exec(SCHEMA_V1);
      db.exec(SCHEMA_V2);
      db.exec('PRAGMA user_version = 2');
      db.exec('COMMIT');
    } catch (error) {
      db.close(); // rolls the open transaction back
      throw error;
    }
  } else if (version !== 2) {
    db.close();
    throw new Error(`Unsupported database schema version ${version}`);
  }
  const putSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  putSetting.run('admin_salt', randomSalt());
  putSetting.run('fake_salt_secret', randomBytes(32).toString('base64url'));
  const setting = (key: string) =>
    (db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string }).value;

  const byId = db.prepare('SELECT * FROM chats WHERE id = ?');
  const bySlug = db.prepare('SELECT * FROM chats WHERE slug = ?');
  const yearsOf = db.prepare(`SELECT y.*, EXISTS (SELECT 1 FROM chat_music m WHERE m.chat_id = y.chat_id AND m.year = y.year) AS music
    FROM chat_years y WHERE y.chat_id = ? ORDER BY y.year`);
  const hasYear = db.prepare('SELECT 1 FROM chat_years WHERE chat_id = ? AND year = ?');
  const years = (chatId: string) => yearsOf.all(chatId).map(toYear);
  const changed = (r: { changes: number | bigint }) => r.changes > 0;

  return {
    adminSalt: () => setting('admin_salt'),
    fakeSaltSecret: () => setting('fake_salt_secret'),
    createChat(c) {
      const id = randomUUID();
      const slug = newSlug();
      const createdAt = now();
      db.prepare('INSERT INTO chats VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)')
        .run(id, slug, c.meta, c.passwordSalt, c.verifier, c.wrappedKey, c.adminWrappedKey, createdAt);
      return { id, slug, ...c, createdAt, revokedAt: null };
    },
    chatById: (id) => { const r = byId.get(id); return r && toChat(r); },
    chatBySlug: (slug) => { const r = bySlug.get(slug); return r && toChat(r); },
    listChats() {
      const stats = db.prepare('SELECT chat_id, COUNT(*) AS n, MAX(viewed_at) AS last FROM views GROUP BY chat_id').all();
      const byChat = new Map(stats.map((s) => [s.chat_id as string, s]));
      return db.prepare('SELECT * FROM chats ORDER BY created_at DESC, rowid DESC').all().map((r) => {
        const chat: Partial<ChatRow> & Omit<ChatRow, 'verifier'> = toChat(r);
        delete chat.verifier;
        const s = byChat.get(chat.id);
        return { ...chat, years: years(chat.id), views: (s?.n as number | undefined) ?? 0, lastViewedAt: (s?.last as number | undefined) ?? null };
      });
    },
    updateMeta: (id, meta) => changed(db.prepare('UPDATE chats SET meta = ? WHERE id = ?').run(meta, id)),
    setPassword: (id, p) =>
      changed(db.prepare('UPDATE chats SET password_salt = ?, verifier = ?, wrapped_key = ? WHERE id = ?')
        .run(p.passwordSalt, p.verifier, p.wrappedKey, id)),
    revoke: (id) => changed(db.prepare('UPDATE chats SET revoked_at = ? WHERE id = ?').run(now(), id)),
    reissue(id) {
      const slug = newSlug();
      return changed(db.prepare('UPDATE chats SET slug = ?, revoked_at = NULL WHERE id = ?').run(slug, id)) ? slug : undefined;
    },
    putYear(chatId, year, y) {
      if (!byId.get(chatId)) return false;
      db.prepare('INSERT OR REPLACE INTO chat_years VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(chatId, year, y.blob, y.firstDate, y.lastDate, y.fullYear ? 1 : 0, now());
      return true;
    },
    getYearBlob: (chatId, year) =>
      (db.prepare('SELECT blob FROM chat_years WHERE chat_id = ? AND year = ?').get(chatId, year) as { blob: string } | undefined)?.blob,
    years,
    putMusic(chatId, year, data) {
      if (!hasYear.get(chatId, year)) return false;
      db.prepare('INSERT OR REPLACE INTO chat_music VALUES (?, ?, ?)').run(chatId, year, data);
      return true;
    },
    getMusic: (chatId, year) =>
      (db.prepare('SELECT data FROM chat_music WHERE chat_id = ? AND year = ?').get(chatId, year) as { data: Uint8Array } | undefined)?.data,
    deleteMusic: (chatId, year) => changed(db.prepare('DELETE FROM chat_music WHERE chat_id = ? AND year = ?').run(chatId, year)),
    recordView(chatId, year) {
      db.prepare('INSERT INTO views (chat_id, year, viewed_at) VALUES (?, ?, ?)').run(chatId, year, now());
    },
    close: () => db.close(),
  };
}
