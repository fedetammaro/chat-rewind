<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { coverageNote, peopleLabel } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const note = $derived(coverageNote(stats.coverage));
</script>

<SlideFrame>
  <h1>
    <span class="kicker" in:fly|global={rise(0)}>{SLIDES_TEXT.intro(stats.year, stats.app)}</span>
    <span class="people" in:fly|global={rise(1)}>{peopleLabel(stats)}</span>
  </h1>
  {#if note}<p class="note" in:fly|global={rise(2)}>{note}</p>{/if}
</SlideFrame>

<style>
  h1 { margin: 0; display: flex; flex-direction: column; gap: 1rem; }
  .kicker { font-size: 1.4rem; font-weight: var(--weight-semi); }
  .people { font-size: 3rem; line-height: 1.05; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  .note { opacity: 0.7; margin-top: 1.5rem; }
</style>
