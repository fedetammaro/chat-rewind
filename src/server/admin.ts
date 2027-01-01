import { Hono } from 'hono';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Deps } from './app.ts';
import { MAX_MUSIC_BYTES } from '../core/audio.ts';
import { FailureLimiter } from './limiter.ts';
import { verifyAdminPassword } from './password.ts';
import { SessionStore } from './sessions.ts';
import { CIPHER_OVERHEAD, hashAuthToken } from '../core/crypto/envelope.ts';
import { isAuthToken, isB64u, isCoverage, isSalt, isWrappedKey, limitBody, mediaType, octets, parseYear, readJson } from './validate.ts';
import { clientIp } from './viewer.ts';
import type { ViewSession } from './viewer.ts';

export const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const COOKIE = 'rw_admin';
const COOKIE_PATH = '/api/admin';
const GLOBAL = 'global';

export function adminRoutes(deps: Deps, viewerSessions: SessionStore<ViewSession>): Hono {
  const { store, now, adminPasswordHash } = deps;
  const sessions = new SessionStore<true>(ADMIN_SESSION_MS, now);
  const ipFailures = new FailureLimiter({ max: 5, windowMs: WINDOW_MS, now });
  const globalFailures = new FailureLimiter({ max: 20, windowMs: WINDOW_MS, now });
  const app = new Hono();

  app.post('/login', async (c) => {
    const body = await readJson(c);
    if (!body || typeof body.password !== 'string') return c.json({ error: 'bad_request' }, 400);
    const ip = clientIp(c);
    if (ipFailures.blocked(ip) || globalFailures.blocked(GLOBAL)) return c.json({ error: 'rate_limited' }, 429);
    // Count before awaiting so parallel requests cannot all pass the check; a success clears both counters.
    ipFailures.fail(ip);
    globalFailures.fail(GLOBAL);
    if (!(await verifyAdminPassword(body.password, adminPasswordHash))) return c.json({ error: 'invalid' }, 401);
    ipFailures.reset(ip);
    globalFailures.reset(GLOBAL);
    setCookie(c, COOKIE, sessions.create(true), {
      path: COOKIE_PATH, httpOnly: true, secure: true, sameSite: 'Strict', maxAge: ADMIN_SESSION_MS / 1000,
    });
    return c.body(null, 204);
  });

  app.use(async (c, next) => {
    const token = getCookie(c, COOKIE);
    if (!token || !sessions.get(token)) return c.json({ error: 'unauthorized' }, 401);
    await next();
  });

  app.post('/logout', (c) => {
    sessions.delete(getCookie(c, COOKIE)!); // the guard guarantees the cookie
    deleteCookie(c, COOKIE, { path: COOKIE_PATH });
    return c.body(null, 204);
  });

  app.get('/settings', (c) => c.json({ adminSalt: store.adminSalt() }));

  const badRequest = (c: Context) => c.json({ error: 'bad_request' }, 400);
  const notFound = (c: Context) => c.json({ error: 'not_found' }, 404);
  const endSessions = (id: string) => viewerSessions.deleteWhere((s) => s.chatId === id);
  const isMeta = (s: unknown) => isB64u(s, 1, 16384);

  app.get('/chats', (c) => c.json({ chats: store.listChats() }));

  app.post('/chats', async (c) => {
    const b = await readJson(c);
    if (!b || !isMeta(b.meta) || !isSalt(b.passwordSalt) || !isAuthToken(b.authToken) || !isWrappedKey(b.wrappedKey) || !isWrappedKey(b.adminWrappedKey)) {
      return badRequest(c);
    }
    const { id } = store.createChat({
      meta: b.meta, passwordSalt: b.passwordSalt, verifier: await hashAuthToken(b.authToken),
      wrappedKey: b.wrappedKey, adminWrappedKey: b.adminWrappedKey,
    });
    return c.json({ chat: store.listChats().find((x) => x.id === id) }, 201); // summary form, verifier excluded
  });

  app.put('/chats/:id/meta', async (c) => {
    const b = await readJson(c);
    if (!b || !isMeta(b.meta)) return badRequest(c);
    return store.updateMeta(c.req.param('id'), b.meta) ? c.body(null, 204) : notFound(c);
  });

  app.put('/chats/:id/password', async (c) => {
    const b = await readJson(c);
    if (!b || !isSalt(b.passwordSalt) || !isAuthToken(b.authToken) || !isWrappedKey(b.wrappedKey)) return badRequest(c);
    const id = c.req.param('id');
    const verifier = await hashAuthToken(b.authToken);
    if (!store.setPassword(id, { passwordSalt: b.passwordSalt, verifier, wrappedKey: b.wrappedKey })) return notFound(c);
    endSessions(id);
    return c.body(null, 204);
  });

  app.post('/chats/:id/revoke', (c) => {
    const id = c.req.param('id');
    if (!store.revoke(id)) return notFound(c);
    endSessions(id);
    return c.body(null, 204);
  });

  app.post('/chats/:id/reissue', (c) => {
    const id = c.req.param('id');
    const slug = store.reissue(id);
    if (!slug) return notFound(c);
    endSessions(id);
    return c.json({ slug });
  });

  app.put('/chats/:id/years/:year', async (c) => {
    const year = parseYear(c.req.param('year'));
    const b = await readJson(c);
    if (year === undefined || !b || !isB64u(b.blob, 1, 3_000_000) || typeof b.fullYear !== 'boolean' || !isCoverage(year, b.firstDate, b.lastDate)) {
      return badRequest(c);
    }
    const ok = store.putYear(c.req.param('id'), year, { blob: b.blob, firstDate: b.firstDate as string, lastDate: b.lastDate as string, fullYear: b.fullYear });
    return ok ? c.body(null, 204) : notFound(c);
  });

  app.get('/chats/:id/years/:year', (c) => {
    const year = parseYear(c.req.param('year'));
    const blob = year === undefined ? undefined : store.getYearBlob(c.req.param('id'), year);
    return blob === undefined ? notFound(c) : c.json({ blob });
  });

  app.put('/chats/:id/years/:year/music', limitBody(MAX_MUSIC_BYTES + CIPHER_OVERHEAD), async (c) => {
    const year = parseYear(c.req.param('year'));
    if (year === undefined || mediaType(c) !== 'application/octet-stream') return badRequest(c);
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (data.length <= CIPHER_OVERHEAD) return badRequest(c);
    return store.putMusic(c.req.param('id'), year, data) ? c.body(null, 204) : notFound(c);
  });

  app.get('/chats/:id/years/:year/music', (c) => {
    const year = parseYear(c.req.param('year'));
    const data = year === undefined ? undefined : store.getMusic(c.req.param('id'), year);
    return data === undefined ? notFound(c) : octets(c, data);
  });

  app.delete('/chats/:id/years/:year/music', (c) => {
    const year = parseYear(c.req.param('year'));
    return year !== undefined && store.deleteMusic(c.req.param('id'), year) ? c.body(null, 204) : notFound(c);
  });

  return app;
}
