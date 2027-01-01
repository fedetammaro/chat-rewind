<script lang="ts">
  import { romeParts } from '../../core/time.ts';
  import { ADMIN } from './copy.ts';
  import type { YearStats } from '../../core/stats/types.ts';
  import Music from '../viewer/Music.svelte';
  import Recap from '../viewer/Recap.svelte';
  import Story from '../viewer/Story.svelte';

  let { stats, loadMusic, onClose }: {
    stats: YearStats; loadMusic?: () => Promise<Uint8Array<ArrayBuffer> | undefined>; onClose: () => void;
  } = $props();
  let recap = $state(false);
  const years = $derived([{ year: stats.year, firstDate: romeParts(stats.coverage.first).date, lastDate: romeParts(stats.coverage.last).date, fullYear: stats.coverage.fullYear }]);
</script>

<div class="overlay">
  <div class="frame">
    {#if recap}
      <Recap {stats} {years} onReplay={() => { recap = false; }} onPickYear={() => {}} />
    {:else}
      <Story {stats} onDone={() => { recap = true; }} />
    {/if}
  </div>
  <!-- Outside the frame, which would scroll the fixed button away. -->
  {#if loadMusic}<Music load={loadMusic} />{/if}
  <button type="button" class="close" onclick={onClose}>{ADMIN.close}</button>
</div>

<style>
  .overlay { position: fixed; inset: 0; z-index: 100; background: rgba(0, 0, 0, 0.7); }
  /* The transform makes the frame the containing block of the viewer's position:fixed layers. */
  .frame { position: absolute; top: 0; bottom: 0; left: 50%; width: 412px; margin-left: -206px; overflow-y: auto; font-weight: var(--weight-semi); transform: translateZ(0); background: #000; box-shadow: 0 0 0 1px var(--border), 0 8px 32px rgba(0, 0, 0, .5); }
  .close { position: absolute; top: 1rem; right: 1rem; z-index: 101; background: var(--card); color: var(--text); }
</style>
