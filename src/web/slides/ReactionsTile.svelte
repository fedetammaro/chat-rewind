<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';

  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();

</script>

<Tile title="Reazione preferita"><strong>{stats.reactions?.top[0]?.key}</strong></Tile>

<style>
  strong { font-size: 1.2rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: break-word; }
</style>
