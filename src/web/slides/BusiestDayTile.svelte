<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDay } from '../lib/format.ts';
  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
</script>

<Tile title="Giorno più intenso"><strong>{fmtDay(stats.busiestDay.date)}</strong></Tile>

<style>
  strong { font-size: 1.4rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
</style>
