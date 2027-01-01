<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDay, fmtInt } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const s = $derived(stats.longestStreak);
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.streak[0]}<span class="hero">{fmtInt(s.days)}</span>{SLIDES_TEXT.streak[1]}</h2>
  <p in:fly|global={rise(1)}>{SLIDES_TEXT.streakDates(fmtDay(s.start), fmtDay(s.end))}</p>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { display: block; color: var(--lime); font-size: 6rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
  p { font-size: 1.1rem; opacity: 0.8; }
</style>
