<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtHour } from '../lib/format.ts';
  import Bars from './Bars.svelte';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const labels = Array.from({ length: 24 }, (_, h) => (h % 6 === 0 ? String(h) : ''));
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.hours[0]}<span class="hero">{fmtHour(stats.busiestHour.hour)}</span>{SLIDES_TEXT.hours[1]}</h2>
  <div in:fly|global={rise(1)}><Bars values={stats.hourHistogram} highlight={stats.busiestHour.hour} {labels} /></div>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { display: block; color: var(--lime); font-size: 4.5rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
