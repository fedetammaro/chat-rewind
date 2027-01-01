import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { adminRoutes } from './admin.ts';
import { SessionStore } from './sessions.ts';
import type { Store } from './store.ts';
import { limitBody } from './validate.ts';
import { VIEW_SESSION_MS, viewerRoutes } from './viewer.ts';
import type { ViewSession } from './viewer.ts';

export interface Deps { store: Store; now: () => number; adminPasswordHash: string; webRoot: string }

const API_LIMIT = 64 * 1024;
const UPLOAD_LIMIT = 3.5 * 1024 * 1024;
const YEAR_UPLOAD = /^\/api\/admin\/chats\/[^/]+\/years\/[^/]+$/;
const MUSIC_UPLOAD = /^\/api\/admin\/chats\/[^/]+\/years\/[^/]+\/music$/;

const self = ["'self'"];
const none = ["'none'"];

export function createApp(deps: Deps): Hono {
  const app = new Hono();

  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: self, scriptSrc: self, styleSrc: self, fontSrc: self, connectSrc: self,
      imgSrc: ["'self'", 'data:'], objectSrc: none, baseUri: none, frameAncestors: none, formAction: self,
      mediaSrc: ["'self'", 'blob:'],
    },
    referrerPolicy: 'no-referrer',
  }));

  app.use(async (c, next) => {
    await next();
    c.header('X-Robots-Tag', 'noindex, nofollow');
    if (!c.req.path.startsWith('/assets/')) c.header('Cache-Control', 'no-store');
  });

  app.use('/api/*', async (c, next) => {
    const { method, path } = c.req;
    // The music route applies its own, larger limit after the admin check.
    if (method === 'PUT' && MUSIC_UPLOAD.test(path)) return next();
    return limitBody(method === 'PUT' && YEAR_UPLOAD.test(path) ? UPLOAD_LIMIT : API_LIMIT)(c, next);
  });

  const viewSessions = new SessionStore<ViewSession>(VIEW_SESSION_MS, deps.now);
  app.route('/api/v', viewerRoutes(deps, viewSessions));
  app.route('/api/admin', adminRoutes(deps, viewSessions));

  app.get('/r/:slug', serveStatic({ root: deps.webRoot, path: 'viewer/index.html' }));
  app.get('/admin', serveStatic({ root: deps.webRoot, path: 'admin/index.html' }));
  app.get('/admin/*', serveStatic({ root: deps.webRoot, path: 'admin/index.html' }));
  app.get('/assets/*', serveStatic({ root: deps.webRoot }));

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((err, c) => {
    console.error(`unhandled error: ${err.name}: ${err.message}`);
    return c.json({ error: 'internal' }, 500);
  });

  return app;
}
