<script lang="ts">
  import * as envelope from '../../core/crypto/envelope.ts';
  import type { YearStats } from '../../core/stats/types.ts';
  import { MESSAGES } from '../lib/copy.ts';
  import { loadMusic, loadYear, slugFromPath, unlock } from './flow.ts';
  import type { FlowDeps, Unlocked, ViewerError } from './flow.ts';
  import Music from './Music.svelte';
  import Notice from './Notice.svelte';
  import Password from './Password.svelte';
  import Recap from './Recap.svelte';
  import Story from './Story.svelte';

  const deps: FlowDeps = { fetch: globalThis.fetch.bind(globalThis), crypto: envelope };
  const slug = slugFromPath(location.pathname);

  type Screen = 'password' | 'opening' | 'story' | 'recap' | 'notice';
  let screen: Screen = $state('password');
  let password = $state('');
  let failed = $state(false);
  let notice = $state('');
  type Action = { label: string; run: () => void };
  let action: Action | undefined = $state();
  let refocus = $state(false);
  let note = $state('');
  let unlocked: Unlocked | undefined = $state();
  let stats: YearStats | undefined = $state();
  let muted = $state(false); // here, so that it survives a change of year

  const backToPassword = (): void => { refocus = true; screen = 'password'; };

  // Every notice sets `action` (or clears it), so an earlier failure's action can never leak onto a later one.
  function showNotice(message: string, next?: Action): void {
    notice = message;
    action = next;
    screen = 'notice';
  }

  function showError(error: ViewerError, next: Action | undefined): void {
    if (error === 'invalid') { failed = true; screen = 'password'; return; }
    if (error === 'expired') {
      unlocked = undefined;
      stats = undefined;
      note = MESSAGES.expired;
      screen = 'password';
      return;
    }
    showNotice(MESSAGES[error], next);
  }

  async function open(year: number): Promise<void> {
    const again: Action = { label: MESSAGES.retry, run: () => void open(year) };
    // A broken year fails the same way on every retry: offer the recap already on screen instead, if there is one.
    const onBroken: Action | undefined = stats && { label: MESSAGES.backToRecap, run: () => { screen = 'recap'; } };
    if (unlocked === undefined) return;
    screen = 'opening';
    try {
      const res = await loadYear(slug, unlocked, year, deps);
      if (!res.ok) return showError(res.error, res.error === 'broken' ? onBroken : again);
      stats = res.value;
      screen = 'story';
    } catch {
      showNotice(MESSAGES.unexpected, again); // the error is not logged: its cause may carry key material
    }
  }

  async function submit(): Promise<void> {
    failed = false;
    refocus = false;
    note = '';
    screen = 'opening';
    try {
      const res = await unlock(slug, password, deps);
      if (!res.ok) return showError(res.error, { label: res.error === 'rate_limited' ? MESSAGES.back : MESSAGES.retry, run: backToPassword });
      unlocked = res.value;
      password = '';
      const latest = res.value.years[0];
      if (latest === undefined) return showNotice(MESSAGES.empty);
      await open(latest.year);
    } catch {
      showNotice(MESSAGES.unexpected, { label: MESSAGES.retry, run: backToPassword });
    }
  }
</script>

<main class:centered={screen === 'password' || screen === 'opening' || screen === 'notice'}>
  {#if screen === 'password'}
    <Password bind:password {failed} {note} {refocus} onSubmit={submit} />
  {:else if screen === 'opening'}
    <h1>Chat Rewind</h1>
    <p role="status">{MESSAGES.opening}</p>
  {:else if screen === 'notice'}
    <Notice message={notice} {action} />
  {:else if stats && unlocked}
    <!-- Decrypted stats of the wrong shape break rendering: show the broken notice, not a blank page. The error is not logged. -->
    <svelte:boundary onerror={() => showNotice(MESSAGES.broken)}>
      {#if screen === 'story'}
        <Story {stats} onDone={() => (screen = 'recap')} />
      {:else}
        <Recap {stats} years={unlocked.years} onReplay={() => (screen = 'story')} onPickYear={(y) => void open(y)} />
      {/if}
    </svelte:boundary>
    <!-- Outside story and recap, so that moving between them does not restart it. -->
    {#if unlocked.years.find((y) => y.year === stats?.year)?.music}
      <Music bind:muted load={(signal) => loadMusic(slug, unlocked!, stats!.year, deps, signal)} />
    {/if}
  {/if}
</main>

<style>
  main.centered { min-height: 100dvh; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1.5rem; }
  h1 { margin: 0 0 1rem; font-size: 2.4rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  p { margin: 0; }
</style>
