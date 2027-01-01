<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDuration } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import RankList from './RankList.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const sorted = $derived(
    Object.entries(stats.replyMedianSeconds).flatMap(([name, s]) => (s === null ? [] : [{ name, s }])).sort((a, b) => a.s - b.s),
  );
  const rows = $derived(sorted.map(({ name, s }) => ({ label: name, value: fmtDuration(s) })));
  const heading = $derived(SLIDES_TEXT.replySpeed(sorted[0]?.name ?? ''));
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>
    {heading[0]}<span class="hero">{fmtDuration(sorted[0]?.s ?? 0)}</span>{heading[1]}
  </h2>
  <div in:fly|global={rise(1)}><RankList {rows} /></div>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { display: block; color: var(--lime); font-size: clamp(2.5rem, 14vw, 4.5rem); overflow-wrap: break-word; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
