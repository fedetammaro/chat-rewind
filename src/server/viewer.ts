import { createHmac, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { Context } from 'hono';
import { hashAuthToken } from '../core/crypto/envelope.ts';
import type { Deps } from './app.ts';
import { FailureLimiter } from './limiter.ts';
import type { SessionStore } from './sessions.ts';
import { isAuthToken, isSlug, octets, parseYear, readJson } from './validate.ts';

export const VIEW_SESSION_MS = 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const COOKIE = 'rw_view';
// Compared against when the slug does not exist, so both paths do the same work.
const DUMMY_VERIFIER = '0'.repeat(64);

export interface ViewSession { chatId: string; slug: string }

export function clientIp(c: Context): string {
  return c.req.header('CF-Connecting-IP') ?? 'no-ip';
}

export function viewerRoutes(deps: Deps, sessions: SessionStore<ViewSession>): Hono {
  const { store, now } = deps;
  const slugFailures = new FailureLimiter({ max: 10, windowMs: WINDOW_MS, now });
  const ipFailures = new FailureLimiter({ max: 30, windowMs: WINDOW_MS, now });
  const invalid = (c: Context) => c.json({ error: 'invalid' }, 401);
  const app = new Hono();

  app.get('/:slug/salt', (c) => {
    const slug = c.req.param('slug');
    const chat = isSlug(slug) ? store.chatBySlug(slug) : undefined;
    if (chat && !chat.revokedAt) return c.json({ salt: chat.passwordSalt });
    const fake = createHmac('sha256', store.fakeSaltSecret()).update(slug).digest().subarray(0, 16);
    return c.json({ salt: fake.toString('base64url') });
  });

  app.post('/:slug/unlock', async (c) => {
    const slug = c.req.param('slug');
    const body = await readJson(c);
    if (!body || !isAuthToken(body.authToken)) return c.json({ error: 'bad_request' }, 400);
    // Hash first: from the blocked check to fail() there must be no await, or parallel requests bypass the limit.
    const given = Buffer.from(await hashAuthToken(body.authToken));
    const ip = `ip:${clientIp(c)}`;
    // Only well-formed slugs get a counter, so random junk cannot grow the map.
    const slugKey = isSlug(slug) ? `slug:${slug}` : undefined;
    if (ipFailures.blocked(ip) || (slugKey && slugFailures.blocked(slugKey))) return c.json({ error: 'rate_limited' }, 429);

    const chat = isSlug(slug) ? store.chatBySlug(slug) : undefined;
    const active = chat && !chat.revokedAt ? chat : undefined;
    const expected = Buffer.from(active?.verifier ?? DUMMY_VERIFIER);
    const ok = given.length === expected.length && timingSafeEqual(given, expected) && active !== undefined;
    if (!ok) {
      ipFailures.fail(ip);
      if (slugKey) slugFailures.fail(slugKey);
      return invalid(c);
    }
    if (slugKey) slugFailures.reset(slugKey);
    const token = sessions.create({ chatId: active.id, slug: active.slug });
    setCookie(c, COOKIE, token, {
      path: `/api/v/${active.slug}`, httpOnly: true, secure: true, sameSite: 'Strict', maxAge: VIEW_SESSION_MS / 1000,
    });
    return c.json({
      chatId: active.id,
      wrappedKey: active.wrappedKey,
      years: store.years(active.id).map(({ year, firstDate, lastDate, fullYear, music }) =>
        ({ year, firstDate, lastDate, fullYear, ...(music && { music }) })),
    });
  });

  // The chat this request's session may read, if any.
  const sessionChat = (c: Context, slug: string) => {
    const token = getCookie(c, COOKIE);
    const session = token ? sessions.get(token) : undefined;
    const chat = session && session.slug === slug ? store.chatBySlug(slug) : undefined;
    return chat && !chat.revokedAt && chat.id === session?.chatId ? chat : undefined;
  };

  app.get('/:slug/years/:year', (c) => {
    const chat = sessionChat(c, c.req.param('slug'));
    if (!chat) return invalid(c);
    const year = parseYear(c.req.param('year'));
    const blob = year === undefined ? undefined : store.getYearBlob(chat.id, year);
    if (year === undefined || blob === undefined) return c.json({ error: 'not_found' }, 404);
    store.recordView(chat.id, year);
    return c.json({ blob });
  });

  app.get('/:slug/years/:year/music', (c) => {
    const chat = sessionChat(c, c.req.param('slug'));
    if (!chat) return invalid(c);
    const year = parseYear(c.req.param('year'));
    const data = year === undefined ? undefined : store.getMusic(chat.id, year);
    return data === undefined ? c.json({ error: 'not_found' }, 404) : octets(c, data);
  });

  return app;
}
