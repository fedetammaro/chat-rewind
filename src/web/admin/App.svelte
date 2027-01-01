<script lang="ts">
  import { onMount } from 'svelte';
  import { createApi } from './api.ts';
  import type { ApiError, Result } from './api.ts';
  import AddYear from './AddYear.svelte';
  import ChatList from './ChatList.svelte';
  import ChatPage from './ChatPage.svelte';
  import { ADMIN } from './copy.ts';
  import { deriveAdminKey } from './keys.ts';
  import Login from './Login.svelte';
  import NewChat from './NewChat.svelte';
  import { createChat, openChats, withMusic } from './ops.ts';
  import type { OpenChat, OpsError } from './ops.ts';
  import Passphrase from './Passphrase.svelte';
  import { parseRoute, routePath } from './router.ts';
  import type { Route } from './router.ts';
  import type { App, ChatKind } from '../../core/model.ts';

  const api = createApi(fetch.bind(globalThis));
  let screen: 'login' | 'passphrase' | 'ready' = $state('login');
  let route: Route = $state(parseRoute(location.pathname) ?? { name: 'list' });
  let adminKey: CryptoKey | null = $state(null);
  let chats: OpenChat[] | null = $state(null); // null: not loaded (yet, or the last fetch failed)
  let session = 0; // bumped on every unlock and logout: a response from an older session is ignored
  let adminSalt = '';
  let first = $state(false);
  let check: string | undefined;
  let error = $state('');
  let busy = $state(false); // a login or unlock is in flight: further submits are ignored

  const messages: Record<ApiError | 'broken', string> = {
    unauthorized: ADMIN.sessionExpired, invalid: ADMIN.wrongLogin, rate_limited: ADMIN.rateLimited,
    not_found: ADMIN.network, bad_request: ADMIN.network, network: ADMIN.network, broken: ADMIN.wrongPassphrase,
  };

  /** Logout and any 'unauthorized' land here: the admin key and the chats are dropped. */
  function toLogin(message: string): void {
    session++;
    adminKey = null;
    chats = null;
    screen = 'login';
    error = message;
  }

  async function logout(): Promise<void> {
    await api.logout(); // even if it fails, the key is dropped locally; the cookie lapses on its own
    toLogin('');
  }

  function fail(e: OpsError): void {
    if (e === 'unauthorized') toLogin(ADMIN.sessionExpired);
    else error = messages[e];
  }

  /** Runs an operation under the current session: a result from an ended session is dropped (null), 'unauthorized' logs out, other errors show. */
  async function run<T>(op: () => Promise<Result<T, OpsError>>): Promise<Result<T, OpsError> | null> {
    const mine = session;
    error = '';
    const r = await op();
    if (mine !== session) return null;
    if (!r.ok) fail(r.error);
    return r;
  }

  // The owner's own name, saved by an earlier chat: pre-fills 'Tu' in the next WhatsApp export.
  const ownerName = $derived.by(() => chats?.map((c) => c.meta?.names['Tu']).find((n) => n !== undefined));

  function update(c: OpenChat): void {
    chats = (chats ?? []).map((x) => (x.summary.id === c.summary.id ? c : x));
  }

  /** Applied to the chat as it is now: a slow upload must not bring back an older copy. */
  function setMusic(id: string, year: number, present: boolean): void {
    chats = (chats ?? []).map((x) => (x.summary.id === id ? withMusic(x, year, present) : x));
  }

  let creating = false; // synchronous guard: a double click must send one request only
  async function create(title: string, app: App, kind: ChatKind, password: string): Promise<void> {
    if (creating || !adminKey) return;
    creating = true;
    busy = true;
    try {
      const key = adminKey;
      const r = await run(() => createChat(api, key, { v: 1, title, app, kind, password, names: {} }));
      if (r?.ok) { chats = [...(chats ?? []), r.value]; go(routePath({ name: 'chat', id: r.value.summary.id })); }
    } finally { creating = false; busy = false; }
  }

  async function refresh(): Promise<boolean> {
    if (!adminKey) return false;
    const mine = session;
    const r = await openChats(api, adminKey);
    if (mine !== session) return false; // the session ended or restarted meanwhile
    if (r.ok) { chats = r.value; error = ''; } else fail(r.error);
    return r.ok;
  }

  async function login(password: string): Promise<void> {
    if (busy) return;
    busy = true;
    try { await doLogin(password); } finally { busy = false; }
  }

  async function doLogin(password: string): Promise<void> {
    const r = await api.login(password);
    if (!r.ok) { error = messages[r.error]; return; }
    const [s, l] = await Promise.all([api.settings(), api.listChats()]);
    if (!s.ok) { fail(s.error); return; }
    if (!l.ok) { fail(l.error); return; }
    adminSalt = s.value.adminSalt;
    check = l.value[0]?.adminWrappedKey;
    first = check === undefined;
    error = '';
    screen = 'passphrase';
  }

  async function unlock(passphrase: string, confirm: string): Promise<void> {
    if (busy) return;
    busy = true;
    try { await doUnlock(passphrase, confirm); } finally { busy = false; }
  }

  async function doUnlock(passphrase: string, confirm: string): Promise<void> {
    const r = await deriveAdminKey(passphrase, adminSalt, check, first ? confirm : undefined);
    if (!r.ok) {
      error = { empty: ADMIN.emptyPassphrase, mismatch: ADMIN.mismatch, wrong_passphrase: ADMIN.wrongPassphrase }[r.error];
      return;
    }
    session++;
    adminKey = r.key;
    error = '';
    if (await refresh()) screen = 'ready';
    else if (screen === 'passphrase') adminKey = null; // e.g. 'broken' (wrong key) or network: stay here with the error
  }

  function go(path: string): void {
    history.pushState(null, '', path);
    route = parseRoute(path) ?? { name: 'list' };
  }

  onMount(() => {
    const onPop = (): void => { route = parseRoute(location.pathname) ?? { name: 'list' }; };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  });

  // Entering the list refetches, so view counts stay fresh.
  $effect(() => { if (screen === 'ready' && route.name === 'list') void refresh(); });
</script>

<header class="bar">
  <h1 class="brand"><span class="logo" aria-hidden="true"></span>{ADMIN.title}</h1>
  {#if screen === 'ready'}
    <nav>
      <a class:on={route.name !== 'new'} aria-current={route.name !== 'new' ? 'page' : undefined} href={routePath({ name: 'list' })} onclick={(e) => { e.preventDefault(); go(routePath({ name: 'list' })); }}>{ADMIN.chats}</a>
      <a class:on={route.name === 'new'} aria-current={route.name === 'new' ? 'page' : undefined} href={routePath({ name: 'new' })} onclick={(e) => { e.preventDefault(); go(routePath({ name: 'new' })); }}>{ADMIN.newChat}</a>
      <button type="button" onclick={() => void logout()}>{ADMIN.logout}</button>
    </nav>
  {/if}
</header>
<main>

{#snippet notFound()}
  <p>{ADMIN.chatNotFound}</p>
  <a href={routePath({ name: 'list' })} onclick={(e) => { e.preventDefault(); go(routePath({ name: 'list' })); }}>{ADMIN.backToList}</a>
{/snippet}

{#if screen === 'login'}
  <Login {error} {busy} onSubmit={(p) => void login(p)} />
{:else if screen === 'passphrase'}
  <Passphrase {first} {error} {busy} onSubmit={(p, c) => void unlock(p, c)} />
{:else}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if route.name === 'list' && chats}
    <ChatList {chats} onNavigate={go} />
  {:else if route.name === 'new'}
    <NewChat {busy} onSubmit={(t, a, k, p) => void create(t, a, k, p)} />
  {:else if route.name === 'chat' && chats}
    {@const id = route.id}
    {@const chat = chats.find((c) => c.summary.id === id)}
    {#if chat}
      {#key chat.summary.id}<ChatPage {chat} {api} {run} onUpdate={update} onMusic={setMusic} onNavigate={go} />{/key}
    {:else}
      {@render notFound()}
    {/if}
  {:else if route.name === 'add' && chats}
    {@const id = route.id}
    {@const chat = chats.find((c) => c.summary.id === id)}
    {#if chat?.meta}
      {#key chat.summary.id}<AddYear {chat} meta={chat.meta} {ownerName} {api} {run} onUpdate={update} onUploaded={refresh} onNavigate={go} />{/key}
    {:else if !chat}
      {@render notFound()}
    {:else}
      <p>{ADMIN.addNeedsRepair}</p>
      <a href={routePath({ name: 'chat', id })} onclick={(e) => { e.preventDefault(); go(routePath({ name: 'chat', id })); }}>{ADMIN.toChat}</a>
    {/if}
  {/if}
{/if}
</main>

<style>
  .bar { background: var(--card); border-bottom: 1px solid var(--border); padding: 12px 18px; display: flex; align-items: center; gap: 6px; }
  .brand { font-weight: 800; font-size: 17px; margin: 0 auto 0 0; display: flex; align-items: center; gap: 8px; }
  .logo { width: 22px; height: 22px; border-radius: var(--radius); background: linear-gradient(160deg, #5b2be0, #d63384 55%, #ff9f1c); }
  nav { display: flex; align-items: center; gap: 6px; }
  nav a { color: #444; text-decoration: none; padding: 6px 10px; border-radius: var(--radius); font-weight: 600; font-size: 14px; }
  nav a.on { background: var(--accent-soft); color: var(--accent); }
</style>
