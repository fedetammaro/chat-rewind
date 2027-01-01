<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import Quote from './Quote.svelte';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.firstOfYear(stats.year)}</h2>
  <div in:fly|global={rise(1)}><Quote quote={stats.firstOfYear} /></div>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 2rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
</style>
