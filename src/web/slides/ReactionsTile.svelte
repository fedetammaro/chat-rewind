<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';

  import Tile from './Tile.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();

</script>

<Tile title={SLIDES_TEXT.tiles.reactions}><strong>{stats.reactions?.top[0]?.key}</strong></Tile>

<style>
  strong { font-size: 1.2rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: break-word; }
</style>
