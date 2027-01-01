<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';

  import Tile from './Tile.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const top = $derived(Object.entries(stats.replyMedianSeconds).flatMap(([n, s]) => (s === null ? [] : [{ n, s }])).sort((a, b) => a.s - b.s)[0]?.n);
</script>

<Tile title={SLIDES_TEXT.tiles.replySpeed}><strong>{top}</strong></Tile>

<style>
  strong { font-size: 1.2rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: break-word; }
</style>
