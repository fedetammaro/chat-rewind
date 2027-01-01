<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtHour } from '../lib/format.ts';
  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
</script>

<Tile title="Ora di punta"><strong>{fmtHour(stats.busiestHour.hour)}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
