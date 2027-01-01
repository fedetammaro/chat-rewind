export type Route = { name: 'list' } | { name: 'new' } | { name: 'chat'; id: string } | { name: 'add'; id: string };

export function routePath(r: Route): string {
  switch (r.name) {
    case 'list': return '/admin';
    case 'new': return '/admin/new';
    case 'chat': return `/admin/chats/${encodeURIComponent(r.id)}`;
    case 'add': return `/admin/chats/${encodeURIComponent(r.id)}/add`;
  }
}

export function parseRoute(pathname: string): Route | null {
  const parts = pathname.replace(/\/$/, '').split('/');
  if (parts[0] !== '' || parts[1] !== 'admin') return null;
  const [, , a, b, c] = parts;
  if (parts.length === 2) return { name: 'list' };
  if (parts.length === 3 && a === 'new') return { name: 'new' };
  if (a !== 'chats' || !b || (parts.length !== 4 && !(parts.length === 5 && c === 'add'))) return null;
  let id: string;
  try { id = decodeURIComponent(b); } catch { return null; } // malformed %-escape: not one of our routes
  return parts.length === 4 ? { name: 'chat', id } : { name: 'add', id };
}
