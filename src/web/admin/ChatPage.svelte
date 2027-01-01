<script lang="ts">
  import { onMount } from 'svelte';
  import { audioType, MAX_MUSIC_BYTES } from '../../core/audio.ts';
  import { normalizePassword } from '../../core/crypto/envelope.ts';
  import type { App, ChatKind } from '../../core/model.ts';
  import type { AdminApi, Result } from './api.ts';
  import { ADMIN, APP_LABEL, KIND_LABEL, KIND_OPTION } from './copy.ts';
  import { routePath } from './router.ts';
  import { changePassword, loadYear, passwordInSync, previewMusic, removeMusic, retitle, reissue, revoke, setMessage, uploadMusic, writeMeta } from './ops.ts';
  import type { OpenChat, OpsError } from './ops.ts';
  import type { ChatMeta } from './meta.ts';
  import type { YearStats } from '../../core/stats/types.ts';
  import MessageEditor from './MessageEditor.svelte';
  import MusicField from './MusicField.svelte';
  import type { MusicNote } from './MusicField.svelte';
  import Preview from './Preview.svelte';
  import PasswordField from './PasswordField.svelte';

  type Run = <T>(op: () => Promise<Result<T, OpsError>>) => Promise<Result<T, OpsError> | null>;
  let { chat, api, run, onUpdate, onMusic, onNavigate }: {
    chat: OpenChat; api: AdminApi; run: Run; onUpdate: (c: OpenChat) => void;
    onMusic: (id: string, year: number, present: boolean) => void; onNavigate: (path: string) => void;
  } = $props();

  let busy = $state(false);
  // svelte-ignore state_referenced_locally: the page is keyed by chat id, so the initial title is the right one
  let title = $state(chat.meta?.title ?? '');
  let app: App = $state('whatsapp');
  let kind: ChatKind = $state('private');
  let newPassword = $state('');
  let retry: { chat: OpenChat; meta: ChatMeta } | null = $state(null); // password saved on the server, meta not
  let desync: boolean | null = $state(null); // null while the check runs; true when the saved password no longer opens the chat
  let checkFailed = $state(false); // the check itself errored, so the saved password is unverified
  let copyError = $state(false);
  let preview: YearStats | null = $state(null);
  let editing: { year: number; message: string } | null = $state(null);
  let messageStatus = $state('');
  let musicNote: (MusicNote & { year: number }) | null = $state(null); // one at a time: any new attempt clears it
  const link = $derived(`${location.origin}/r/${chat.summary.slug}`);
  const revoked = $derived(chat.summary.revokedAt !== null);

  onMount(() => { void passwordInSync(chat).then((ok) => { desync = !ok; }, () => { checkFailed = true; }); });

  /** Runs one operation at a time; a stale (null) or failed result is dropped, App shows the error. */
  async function act<T>(op: () => Promise<Result<T, OpsError>>, then: (v: T) => void): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const r = await run(op);
      if (r?.ok) then(r.value);
    } finally { busy = false; }
  }

  /** Spies on setPassword: a 'network' error from changePassword is ambiguous, but only a meta failure leaves the password changed. */
  async function changing(password: string, base: ChatMeta): Promise<void> {
    let passwordSet = false;
    const spy: AdminApi = { ...api, setPassword: async (...a) => { const r = await api.setPassword(...a); passwordSet = r.ok; return r; } };
    await act(async () => {
      const r = await changePassword(spy, chat, password, base);
      if (!r.ok && passwordSet) retry = { chat, meta: { ...base, password } };
      return r;
    }, (c) => { retry = null; desync = false; checkFailed = false; onUpdate(c); });
  }

  function retryMeta(): Promise<void> {
    if (!retry) return Promise.resolve();
    const { chat: c, meta } = retry;
    return act(() => writeMeta(api, c, meta), (n) => { retry = null; desync = false; checkFailed = false; onUpdate(n); });
  }

  function editMessage(year: number): Promise<void> {
    if (editing?.year === year) return Promise.resolve(); // reloading would discard the unsaved draft
    return act(() => loadYear(api, chat, year), (s) => { editing = { year, message: s.message ?? '' }; messageStatus = ''; });
  }

  function saveMessage(year: number, text: string): Promise<void> {
    messageStatus = '';
    const message = text.trim();
    return act(() => setMessage(api, chat, year, message), () => {
      editing = { year, message };
      messageStatus = message ? ADMIN.messageSaved : ADMIN.messageRemoved;
    });
  }

  /** Size first, so that a huge file is never read; a refused file sends nothing. */
  function pickMusic(year: number, file: File): Promise<void> {
    musicNote = null;
    const target = chat; // the upload may end after this page is gone
    const refuse = (text: string) => { musicNote = { year, text, error: true }; return { ok: true as const, value: false as const }; };
    return act<void | false>(async () => {
      if (file.size > MAX_MUSIC_BYTES) return refuse(ADMIN.musicTooBig);
      const buffer = await file.arrayBuffer().catch(() => null); // e.g. the file was moved meanwhile
      if (!buffer) return refuse(ADMIN.workerFailed);
      const bytes = new Uint8Array(buffer);
      if (!audioType(bytes)) return refuse(ADMIN.musicWrongType);
      musicNote = { year, text: ADMIN.musicLoading, error: false };
      const sent = await uploadMusic(api, target, year, bytes);
      if (!sent.ok) musicNote = null; // App shows the error
      return sent;
    }, (sent) => {
      if (sent === false) return;
      onMusic(target.summary.id, year, true);
      musicNote = { year, text: ADMIN.musicSaved, error: false };
    });
  }

  function dropMusic(year: number): Promise<void> {
    musicNote = null;
    const target = chat;
    return act(() => removeMusic(api, target, year), () => {
      onMusic(target.summary.id, year, false);
      musicNote = { year, text: ADMIN.musicRemoved, error: false };
    });
  }

  function copy(text: string): void {
    copyError = false;
    navigator.clipboard.writeText(text).catch(() => { copyError = true; });
  }
</script>

{#if chat.meta === null}
  <h2>{ADMIN.unreadable}</h2>
  <p>{ADMIN.repair}</p>
  <form class="card" onsubmit={(e) => { e.preventDefault(); void changing(newPassword, { v: 1, title: title.trim(), app, kind, password: newPassword, names: {} }); }}>
    <label for="rp-title">{ADMIN.chatTitle}</label>
    <input id="rp-title" type="text" autocomplete="off" bind:value={title} />
    <label for="rp-app">{ADMIN.app}</label>
    <select id="rp-app" bind:value={app}>{#each Object.entries(APP_LABEL) as [v, label] (v)}<option value={v}>{label}</option>{/each}</select>
    <label for="rp-kind">{ADMIN.kind}</label>
    <select id="rp-kind" bind:value={kind}>{#each Object.entries(KIND_OPTION) as [v, label] (v)}<option value={v}>{label}</option>{/each}</select>
    <PasswordField id="rp-pw" label={ADMIN.sectionPassword} bind:value={newPassword} />
    <button type="submit" disabled={busy || title.trim() === '' || normalizePassword(newPassword) === ''}>{ADMIN.repairChat}</button>
  </form>
{:else}
  {@const meta = chat.meta}
  {@const path = routePath({ name: 'add', id: chat.summary.id })}
  <h2>{meta.title}</h2>
  <p>{APP_LABEL[meta.app]} · {KIND_LABEL[meta.kind]}</p>
  {#if revoked}<p><strong>{ADMIN.revoked}</strong></p>{/if}
  <div class="card chat-card">
    <section>
      <h3>{ADMIN.sectionLink}</h3>
      <p class="row">{ADMIN.link}: <code data-testid="link">{link}</code> <button type="button" onclick={() => copy(link)}>{ADMIN.copy}</button></p>
    </section>
    <section>
      <h3>{ADMIN.sectionPassword}</h3>
      {#if desync === false}<p class="row">{ADMIN.sectionPassword}: <code data-testid="password">{meta.password}</code> <button type="button" onclick={() => copy(meta.password)}>{ADMIN.copy}</button></p>{:else if desync === null && !checkFailed}<p class="note">{ADMIN.passwordChecking}</p>{/if}
      {#if copyError}<p role="alert">{ADMIN.copyFailed}</p>{/if}
      <p class="note">{ADMIN.channelAdvice}</p>
    </section>
    <section class="grid2">
      <form onsubmit={(e) => { e.preventDefault(); void act(() => retitle(api, chat, title.trim()), onUpdate); }}>
        <label for="cp-title">{ADMIN.chatTitle}</label>
        <div class="row">
          <input id="cp-title" type="text" autocomplete="off" bind:value={title} />
          <button type="submit" disabled={busy || title.trim() === ''}>{ADMIN.saveTitle}</button>
        </div>
      </form>
      <div>
        {#if desync}<p role="alert">{ADMIN.passwordDesync}</p>{/if}
        {#if checkFailed}<p role="alert">{ADMIN.passwordCheckFailed}</p>{/if}
        <form onsubmit={(e) => { e.preventDefault(); void changing(newPassword, meta); }}>
          <PasswordField id="cp-pw" label={ADMIN.newPassword} bind:value={newPassword} />
          <button type="submit" class="primary" disabled={busy || normalizePassword(newPassword) === ''}>{ADMIN.changePassword}</button>
        </form>
      </div>
    </section>
    <section>
      <h3>{ADMIN.years}</h3>
      <ul>{#each chat.summary.years as { year: y, music } (y)}<li>{y} <button type="button" disabled={busy} onclick={() => void act(() => loadYear(api, chat, y), (s) => { preview = s; })}>{ADMIN.preview}</button> <button type="button" disabled={busy} aria-label={`${ADMIN.finalMessage} ${y}`} onclick={() => void editMessage(y)}>{ADMIN.finalMessage}</button>
        <MusicField year={y} present={music === true} {busy} note={musicNote?.year === y ? musicNote : null} onPick={(file) => void pickMusic(y, file)} onRemove={() => void dropMusic(y)} />
      </li>{/each}</ul>
      {#if editing}
        {@const year = editing.year}
        {#key year}<MessageEditor {year} message={editing.message} {busy} onSave={(text) => void saveMessage(year, text)} onEdit={() => { messageStatus = ''; }} />{/key}
        {#if messageStatus}<p role="status">{messageStatus}</p>{/if}
      {/if}
      <a class="button primary" href={path} onclick={(e) => { e.preventDefault(); onNavigate(path); }}>{ADMIN.addYear}</a>
    </section>
    <section>
      <h3>{ADMIN.sectionAccess}</h3>
      <p class="row">
        <button type="button" class="danger" disabled={busy || revoked} onclick={() => {
          if (confirm(ADMIN.revokeConfirm)) void act(() => revoke(api, chat), () => onUpdate({ ...chat, summary: { ...chat.summary, revokedAt: Date.now() } }));
        }}>{ADMIN.revoke}</button>
        <button type="button" disabled={busy} onclick={() => {
          if (confirm(ADMIN.reissueNote)) void act(() => reissue(api, chat), (slug) => onUpdate({ ...chat, summary: { ...chat.summary, slug, revokedAt: null } }));
        }}>{ADMIN.newLink}</button>
      </p>
      <p class="note">{ADMIN.reissueNote}</p>
    </section>
  </div>
{/if}

{#if preview}<Preview stats={preview} loadMusic={previewMusic(api, chat, preview.year)} onClose={() => { preview = null; }} />{/if}

{#if retry}
  <p role="alert">{ADMIN.metaRetry}</p>
  <code data-testid="retry-password">{retry.meta.password}</code>
  <button type="button" disabled={busy} onclick={() => void retryMeta()}>{ADMIN.retry}</button>
{/if}
