<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtInt } from '../lib/format.ts';
  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
</script>

<Tile title="Giorni attivi"><strong>{fmtInt(Object.keys(stats.heatmap).length)}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
