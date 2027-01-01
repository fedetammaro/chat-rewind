<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';

  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();

</script>

<Tile title="Membri"><strong>{Object.keys(stats.totals.bySender).length}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: anywhere; }
</style>
