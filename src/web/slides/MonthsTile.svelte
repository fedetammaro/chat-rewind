<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
  const n = $derived(stats.firstOfMonth.filter((q) => q !== null).length);
</script>

<Tile title="Mesi con messaggi"><strong>{n}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
