<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';

  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();

</script>

<Tile title="Emoji"><strong>{stats.topEmoji[0]?.key}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: anywhere; }
</style>
