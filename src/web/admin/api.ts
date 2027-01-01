import type { ChatSummary } from '../../server/store.ts';

export type ApiError = 'unauthorized' | 'invalid' | 'rate_limited' | 'not_found' | 'bad_request' | 'network';
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type R<T> = Promise<Result<T, ApiError>>;

export interface AdminApi {
  login(password: string): R<void>;
  logout(): R<void>;
  settings(): R<{ adminSalt: string }>;
  listChats(): R<ChatSummary[]>;
  createChat(b: { meta: string; passwordSalt: string; authToken: string; wrappedKey: string; adminWrappedKey: string }): R<ChatSummary>;
  putMeta(id: string, meta: string): R<void>;
  setPassword(id: string, b: { passwordSalt: string; authToken: string; wrappedKey: string }): R<void>;
  revoke(id: string): R<void>;
  reissue(id: string): R<{ slug: string }>;
  putYear(id: string, year: number, b: { blob: string; firstDate: string; lastDate: string; fullYear: boolean }): R<void>;
  getYear(id: string, year: number): R<{ blob: string }>;
  putMusic(id: string, year: number, data: Uint8Array<ArrayBuffer>): R<void>;
  getMusic(id: string, year: number): R<Uint8Array<ArrayBuffer>>;
  deleteMusic(id: string, year: number): R<void>;
}

const STATUS: Record<number, ApiError> = { 429: 'rate_limited', 404: 'not_found', 400: 'bad_request' };

export function createApi(fetch: typeof globalThis.fetch): AdminApi {
  type Read<T> = (res: Response) => Promise<T>;
  const json = <T>(pick: (j: Record<string, unknown>) => T): Read<T> => async (res) => pick(await res.json());
  const nothing = async <T>(res: Response): Promise<T> => {
    if (res.status !== 204) await res.json(); // an unreadable body is still a failure
    return undefined as T;
  };
  /** A Uint8Array body goes out raw, anything else as JSON. */
  // The union looks redundant, but it is what makes `raw` narrow `body` to something fetch accepts.
  async function call<T>(method: string, path: string, body?: object | Uint8Array<ArrayBuffer>, read: Read<T> = nothing): R<T> {
    try {
      const raw = body instanceof Uint8Array;
      const res = await fetch(`/api/admin${path}`, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
        body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      });
      if (res.status === 401) return { ok: false, error: path === '/login' ? 'invalid' : 'unauthorized' };
      if (STATUS[res.status]) return { ok: false, error: STATUS[res.status]! };
      if (!res.ok) return { ok: false, error: 'network' };
      return { ok: true, value: await read(res) };
    } catch {
      return { ok: false, error: 'network' }; // a rejected fetch or an unreadable body: the caller can only retry
    }
  }
  const chat = (id: string): string => `/chats/${encodeURIComponent(id)}`;
  const music = (id: string, year: number): string => `${chat(id)}/years/${year}/music`;
  return {
    login: (password) => call('POST', '/login', { password }),
    logout: () => call('POST', '/logout'),
    settings: () => call('GET', '/settings', undefined, json((j) => ({ adminSalt: j.adminSalt as string }))),
    listChats: () => call('GET', '/chats', undefined, json((j) => j.chats as ChatSummary[])),
    createChat: (b) => call('POST', '/chats', b, json((j) => j.chat as ChatSummary)),
    putMeta: (id, meta) => call('PUT', `${chat(id)}/meta`, { meta }),
    setPassword: (id, b) => call('PUT', `${chat(id)}/password`, b),
    revoke: (id) => call('POST', `${chat(id)}/revoke`),
    reissue: (id) => call('POST', `${chat(id)}/reissue`, undefined, json((j) => ({ slug: j.slug as string }))),
    putYear: (id, year, b) => call('PUT', `${chat(id)}/years/${year}`, b),
    getYear: (id, year) => call('GET', `${chat(id)}/years/${year}`, undefined, json((j) => ({ blob: j.blob as string }))),
    putMusic: (id, year, data) => call('PUT', music(id, year), data),
    getMusic: (id, year) => call('GET', music(id, year), undefined, async (res) => new Uint8Array(await res.arrayBuffer())),
    deleteMusic: (id, year) => call('DELETE', music(id, year)),
  };
}
