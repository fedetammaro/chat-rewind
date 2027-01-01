<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDuration, fmtInt } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import RankList from './RankList.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const KINDS = ['photo', 'video', 'voice', 'sticker', 'gif', 'file', 'other', 'links'] as const;
  const rows = $derived(KINDS.filter((k) => stats.media[k] > 0).map((k) => ({ label: SLIDES_TEXT.mediaRows[k], value: fmtInt(stats.media[k]) })));
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.media}</h2>
  <div in:fly|global={rise(1)}><RankList {rows} /></div>
  {#if stats.media.voiceSeconds}
    <p in:fly|global={rise(2)}>{SLIDES_TEXT.voiceTime[0]}<span class="hero">{fmtDuration(stats.media.voiceSeconds)}</span>{SLIDES_TEXT.voiceTime[1]}</p>
  {/if}
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  p { margin: 1.5rem 0 0; }
  .hero { color: var(--lime); font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
