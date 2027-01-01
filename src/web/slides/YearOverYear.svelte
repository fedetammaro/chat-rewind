<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtYearOverYear } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';

  let { stats }: { stats: YearStats } = $props();
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>Rispetto all'anno scorso</h2>
  {#if stats.previousYear}
    <p class="hero" in:fly|global={rise(1)}>{fmtYearOverYear(stats.previousYear, stats.year)}</p>
  {/if}
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { color: var(--lime); font-size: 3rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
