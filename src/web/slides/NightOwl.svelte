<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtPct } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import Quote from './Quote.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.nightOwl[0]}<span class="hero">{fmtPct(stats.nightOwl.share)}</span>{SLIDES_TEXT.nightOwl[1]}</h2>
  {#if stats.nightOwl.latest}
    <p in:fly|global={rise(1)}>{SLIDES_TEXT.nightOwlLatest}</p>
    <div in:fly|global={rise(2)}><Quote quote={stats.nightOwl.latest} /></div>
  {/if}
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { display: block; color: var(--lime); font-size: 4.5rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
  p { margin: 1rem 0 0; opacity: 0.8; }
</style>
