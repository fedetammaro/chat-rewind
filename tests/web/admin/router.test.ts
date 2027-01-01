import { describe, expect, it } from 'vitest';
import { parseRoute, routePath } from '../../../src/web/admin/router.ts';
import type { Route } from '../../../src/web/admin/router.ts';

describe('admin router', () => {
  it.each<Route>([
    { name: 'list' }, { name: 'new' }, { name: 'chat', id: 'abc-1' }, { name: 'add', id: 'abc-1' },
  ])('round-trips %j', (r) => {
    expect(parseRoute(routePath(r))).toEqual(r);
  });

  it('builds the documented paths', () => {
    expect(routePath({ name: 'list' })).toBe('/admin');
    expect(routePath({ name: 'new' })).toBe('/admin/new');
    expect(routePath({ name: 'chat', id: 'x' })).toBe('/admin/chats/x');
    expect(routePath({ name: 'add', id: 'x' })).toBe('/admin/chats/x/add');
  });

  it('maps /admin/ to the list', () => {
    expect(parseRoute('/admin/')).toEqual({ name: 'list' });
  });

  it.each(['/admin/nope/x', '/admin/chats', '/admin/chats/', '/admin/chats/a/b', '/other', '/admin/new/x', '/admin/chats/%E0', '/admin/chats/%E0/add'])('rejects %s', (p) => {
    expect(parseRoute(p)).toBeNull();
  });
});
