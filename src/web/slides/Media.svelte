<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDuration, fmtInt } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import RankList from './RankList.svelte';

  let { stats }: { stats: YearStats } = $props();
  const KINDS = [['photo', 'Foto'], ['video', 'Video'], ['voice', 'Vocali'], ['sticker', 'Sticker'], ['gif', 'GIF'], ['file', 'File'], ['other', 'Altro'], ['links', 'Link']] as const;
  const rows = $derived(KINDS.filter(([k]) => stats.media[k] > 0).map(([k, label]) => ({ label, value: fmtInt(stats.media[k]) })));
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>Foto, vocali e tutto il resto</h2>
  <div in:fly|global={rise(1)}><RankList {rows} /></div>
  {#if stats.media.voiceSeconds}
    <p in:fly|global={rise(2)}>In vocali avete parlato per <span class="hero">{fmtDuration(stats.media.voiceSeconds)}</span></p>
  {/if}
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  p { margin: 1.5rem 0 0; }
  .hero { color: var(--lime); font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
