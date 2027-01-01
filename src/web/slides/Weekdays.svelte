<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtWeekday } from '../lib/format.ts';
  import Bars from './Bars.svelte';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const labels = Array.from({ length: 7 }, (_, i) => fmtWeekday(i).slice(0, 1).toUpperCase());
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.weekdays[0]}<span class="hero">{fmtWeekday(stats.busiestWeekday.weekday)}</span>{SLIDES_TEXT.weekdays[1]}</h2>
  <div in:fly|global={rise(1)}><Bars values={stats.weekdayHistogram} highlight={stats.busiestWeekday.weekday} {labels} /></div>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { display: block; color: var(--lime); font-size: 3.2rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); text-transform: capitalize; }
</style>
