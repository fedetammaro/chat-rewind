<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDay, fmtMessages } from '../lib/format.ts';
  import Quote from './Quote.svelte';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const b = $derived(stats.busiestDay);
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.busiestDay[0]}<span class="hero">{fmtDay(b.date)}</span>{SLIDES_TEXT.busiestDay[1]}</h2>
  <p in:fly|global={rise(1)}>{SLIDES_TEXT.busiestDayOpening(fmtMessages(b.count))}</p>
  <div in:fly|global={rise(2)}><Quote quote={b.first} tilt={2} /></div>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { display: block; color: var(--lime); font-size: 3.5rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
  p { margin: 1rem 0 0; }
</style>
