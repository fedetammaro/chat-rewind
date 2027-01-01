<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { YearStats } from '../../core/stats/types.ts';
  import { romeParts } from '../../core/time.ts';
  import type { Result } from './api.ts';
  import { ADMIN } from './copy.ts';
  import { findMerges, namesToSave, prefillNames } from './names.ts';
  import type { Names } from './names.ts';
  import { loadYear, previewMusic, storedMessage, uploadYear, writeMeta } from './ops.ts';
  import type { OpenChat, OpsError } from './ops.ts';
  import type { ChatMeta } from './meta.ts';
  import { createParser } from './parser.ts';
  import Preview from './Preview.svelte';
  import { routePath } from './router.ts';
  import type { AdminApi } from './api.ts';
  import { defaultYear } from './years.ts';
  import type { BuiltYear } from './years.ts';
  import type { WorkerRequest, WorkerResponse } from './worker-core.ts';
  import { readExport, ZipError } from './zip.ts';

  type Run = <T>(op: () => Promise<Result<T, OpsError>>) => Promise<Result<T, OpsError> | null>;
  type Parsed = Extract<WorkerResponse, { op: 'parse' }>;
  let { chat, meta, ownerName, api, run, onUpdate, onUploaded, onNavigate }: {
    chat: OpenChat; meta: ChatMeta; ownerName: string | undefined; api: AdminApi; run: Run;
    onUpdate: (c: OpenChat) => void; onUploaded: () => Promise<boolean>; onNavigate: (path: string) => void;
  } = $props();

  const back = $derived(routePath({ name: 'chat', id: chat.summary.id }));
  const parser = createParser();
  onDestroy(() => parser.terminate());

  let busy = $state(false); // the worker takes one request at a time
  let error = $state('');
  let done = $state('');
  let parsed = $state<Parsed | null>(null);
  let year = $state(0);
  let fullYear = $state(false);
  let names: Names = $state({});
  let preview = $state<YearStats | null>(null);
  let built: { key: string; value: BuiltYear } | null = null; // the last build, valid while year, coverage flag, names and the previous and current uploads are unchanged

  const have = (y: number): boolean => chat.summary.years.some((i) => i.year === y);
  const blank = $derived(parsed !== null && parsed.participants.some((p) => (names[p] ?? '').trim() === ''));
  const merges = $derived(parsed ? findMerges(parsed.participants, names) : []);
  const cov = $derived(parsed?.coverage[year]);

  async function send(req: WorkerRequest): Promise<WorkerResponse | null> {
    try {
      return await parser.run(req);
    } catch {
      error = ADMIN.workerFailed;
      return null;
    }
  }

  function describe(r: Extract<WorkerResponse, { ok: false }>): string {
    switch (r.error) {
      case 'wrong_app': return ADMIN.wrongApp(meta.app === 'whatsapp' ? 'WhatsApp' : 'Telegram');
      case 'empty_year': return ADMIN.emptyYear;
      case 'empty_name': return ADMIN.emptyName;
      default: return ADMIN.parseError;
    }
  }

  async function pick(e: Event): Promise<void> {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file || busy) return;
    busy = true;
    parsed = null; built = null; error = ''; done = '';
    try {
      let text: string;
      try {
        text = await readExport(file);
      } catch (err) {
        error = err instanceof ZipError ? ADMIN.zipUnreadable : ADMIN.workerFailed; // otherwise e.g. the file was moved meanwhile
        return;
      }
      const r = await send({ op: 'parse', app: meta.app, text });
      if (!r) return;
      if (!r.ok) { error = describe(r); return; }
      if (r.op !== 'parse') return;
      if (r.years.length === 0) { error = ADMIN.emptyYear; return; }
      parsed = r;
      year = defaultYear(r.years, romeParts(Date.now()).year);
      fullYear = r.coverage[year]!.guess;
      names = prefillNames(r.participants, meta.names, ownerName);
    } finally { busy = false; }
  }

  function pickYear(): void { fullYear = parsed!.coverage[year]!.guess; }

  /** Builds with the current inputs, or returns the last build when nothing changed. */
  async function build(): Promise<BuiltYear | null> {
    const uploadedAt = (y: number): number | undefined => chat.summary.years.find((i) => i.year === y)?.uploadedAt;
    const key = JSON.stringify([year, fullYear, names, uploadedAt(year - 1), uploadedAt(year)]);
    if (built?.key === key) return built.value;
    let previous: YearStats | undefined;
    if (have(year - 1)) {
      const p = await run(() => loadYear(api, chat, year - 1));
      if (!p?.ok) return null;
      previous = p.value;
    }
    let message: string | undefined;
    if (have(year)) { // a new export must not drop the message of the stored year
      const m = await run(() => storedMessage(api, chat, year));
      if (!m?.ok) return null;
      message = m.value;
    }
    const r = await send({ op: 'build', year, kind: meta.kind, fullYear, names: $state.snapshot(names), title: meta.title, previous });
    if (!r) return null;
    if (!r.ok) { error = describe(r); return null; }
    if (r.op !== 'build') return null;
    if (message) r.built.stats.message = message;
    built = { key, value: r.built };
    return r.built;
  }

  async function showPreview(): Promise<void> {
    if (busy || !parsed || blank) return;
    busy = true; error = ''; done = '';
    try {
      const b = await build();
      if (b) preview = b.stats;
    } finally { busy = false; }
  }

  async function upload(): Promise<void> {
    if (busy || !parsed || blank) return;
    if (have(year) && !confirm(ADMIN.replace(year))) return;
    busy = true; error = ''; done = '';
    const stale = have(year + 1); // known before the upload refreshes the chat
    const y = year;
    try {
      const b = await build();
      if (!b) return;
      const up = await run(() => uploadYear(api, chat, b));
      if (!up?.ok) return;
      done = ADMIN.uploaded(y) + (stale ? ` ${ADMIN.staleNext(y)}` : '');
      const m = await run(() => writeMeta(api, chat, { ...meta, names: namesToSave(meta.names, names) }));
      if (m?.ok) onUpdate(m.value);
      await onUploaded();
    } finally { busy = false; }
  }
</script>

<h2>{meta.title}</h2>
{#if error}<p role="alert">{error}</p>{/if}
{#if done}<p role="status">{done}</p>{/if}

<div class="card step">
  <label for="ay-file">{ADMIN.file}</label>
  <input id="ay-file" type="file" accept=".md,.json,.txt,.zip" disabled={busy} onchange={(e) => void pick(e)} />
</div>

{#if parsed}
  <div class="card step">
    <label for="ay-year">{ADMIN.year}</label>
    <select id="ay-year" bind:value={year} onchange={pickYear} disabled={busy}>
      {#each parsed.years as y (y)}<option value={y}>{y}</option>{/each}
    </select>
    {#if parsed.ambiguousDates}<p role="alert">{ADMIN.ambiguousDates}</p>{/if}
    {#if cov}<p>{ADMIN.fromTo(cov.first, cov.last)}</p>{/if}
    <label><input type="checkbox" bind:checked={fullYear} disabled={busy} /> {ADMIN.fullYear}</label>
  </div>

  <div class="card step">
    {#each parsed.participants as p, i (p)}
      <label for={`ay-n-${i}`}>{p}</label>
      <input id={`ay-n-${i}`} type="text" autocomplete="off" bind:value={names[p]} />
    {/each}
    {#each merges as g (g[0])}<p>{ADMIN.merge(g)}</p>{/each}
    {#if blank}<p role="alert">{ADMIN.emptyName}</p>{/if}
  </div>

  <div class="card step actions">
    <button type="button" disabled={busy || blank} onclick={() => void showPreview()}>{ADMIN.preview}</button>
    <button type="button" class="primary" disabled={busy || blank} onclick={() => void upload()}>{ADMIN.upload(year)}</button>
  </div>
{/if}

{#if preview}<Preview stats={preview} loadMusic={previewMusic(api, chat, preview.year)} onClose={() => { preview = null; }} />{/if}
<p><a href={back} onclick={(e) => { e.preventDefault(); onNavigate(back); }}>{ADMIN.backToChat}</a></p>
