<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';

  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
  const top = $derived(Object.entries(stats.starters).sort((a, b) => b[1] - a[1])[0]?.[0]);
</script>

<Tile title="Inizia più spesso"><strong>{top}</strong></Tile>

<style>
  strong { font-size: 1.2rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: break-word; }
</style>
