import { copyFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeApp } from './helpers.ts';

describe('static pages', () => {
  it('serves the viewer for any slug', async () => {
    const { app } = makeApp();
    const a = await app.request('/r/AAAAAAAAAAAAAAAAAAAAAA');
    const b = await app.request('/r/anything-at-all');
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(await a.text()).toBe('<p>viewer</p>');
    expect(await b.text()).toBe('<p>viewer</p>');
  });

  it('serves the admin page and assets', async () => {
    const { app } = makeApp();
    expect(await (await app.request('/admin')).text()).toBe('<p>admin</p>');
    expect(await (await app.request('/admin/chats/1')).text()).toBe('<p>admin</p>');
    const js = await app.request('/assets/app.js');
    expect(js.status).toBe(200);
    expect(await js.text()).toBe('console.log(1);');
  });

  it.each(['it', 'en'] as const)('marks both pages with the chosen language: %s', async (lang) => {
    const { app, webRoot } = makeApp({ lang });
    for (const page of ['viewer', 'admin']) copyFileSync(`src/web/${page}/index.html`, join(webRoot, page, 'index.html'));
    for (const path of ['/r/x', '/admin', '/admin/chats/1']) {
      const res = await app.request(path);
      expect(res.headers.get('Content-Type'), path).toMatch(/^text\/html; charset=utf-8$/i);
      expect(await res.text(), path).toContain(`<html lang="${lang}">`);
    }
  });

  it('answers 404 when the web app is not built', async () => {
    const { app, webRoot } = makeApp();
    rmSync(join(webRoot, 'viewer/index.html'));
    expect((await app.request('/r/x')).status).toBe(404);
  });

  it('rejects path traversal with 404', async () => {
    const { app } = makeApp();
    for (const p of ['/assets/../viewer/index.html', '/assets/%2e%2e/viewer/index.html', '/assets/%2E%2E%2Fviewer/index.html', '/assets/%zz']) {
      const res = await app.request(p);
      expect(res.status, p).toBe(404);
      expect(await res.text()).not.toContain('viewer');
    }
  });
});

describe('headers', () => {
  it('sets security headers on every response', async () => {
    const { app } = makeApp();
    for (const p of ['/r/x', '/nope', '/api/nope', '/assets/app.js']) {
      const res = await app.request(p);
      expect(res.headers.get('X-Robots-Tag'), p).toBe('noindex, nofollow');
      expect(res.headers.get('Referrer-Policy'), p).toBe('no-referrer');
      expect(res.headers.get('X-Content-Type-Options'), p).toBe('nosniff');
      const csp = res.headers.get('Content-Security-Policy') ?? '';
      for (const d of ["default-src 'self'", "script-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'"]) {
        expect(csp, p).toContain(d);
      }
      expect(csp).not.toContain('unsafe-inline');
      expect(csp).not.toContain('unsafe-eval');
    }
  });

  it('sends no-store on api and html but not assets', async () => {
    const { app } = makeApp();
    expect((await app.request('/api/nope')).headers.get('Cache-Control')).toBe('no-store');
    expect((await app.request('/r/x')).headers.get('Cache-Control')).toBe('no-store');
    expect((await app.request('/admin')).headers.get('Cache-Control')).toBe('no-store');
    expect((await app.request('/assets/app.js')).headers.get('Cache-Control')).not.toBe('no-store');
  });
});

describe('errors', () => {
  it('returns 404 json for unknown paths', async () => {
    const res = await makeApp().app.request('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });

  it('returns 413 for oversized api bodies, even on unknown routes', async () => {
    const res = await makeApp().app.request('/api/v/x/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pad: 'a'.repeat(70 * 1024) }),
    });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'too_large' });
  });

  it('allows up to 3.5 MiB on the year upload route only', async () => {
    const { app } = makeApp();
    const big = 'a'.repeat(1024 * 1024);
    const put = await app.request('/api/admin/chats/1/years/2024', { method: 'PUT', body: big });
    expect(put.status).toBe(401);
    const post = await app.request('/api/admin/chats/1/years/2024', { method: 'POST', body: big });
    expect(post.status).toBe(413);
    const tooBig = await app.request('/api/admin/chats/1/years/2024', { method: 'PUT', body: 'a'.repeat(4 * 1024 * 1024) });
    expect(tooBig.status).toBe(413);
  });

  it('returns 500 json without a stack when a route throws', async () => {
    const { app } = makeApp();
    app.get('/api/boom', () => { throw new Error('secret detail'); });
    const res = await app.request('/api/boom');
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'internal' });
    expect(text).not.toContain('secret detail');
    expect(text).not.toContain('at ');
  });
});
