<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtInt, mediaTotal } from '../lib/format.ts';
  import Tile from './Tile.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const total = $derived(mediaTotal(stats.media));
</script>

<Tile title={SLIDES_TEXT.tiles.media}><strong>{fmtInt(total)}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: anywhere; }
</style>
