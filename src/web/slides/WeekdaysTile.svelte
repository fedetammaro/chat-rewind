<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtWeekday } from '../lib/format.ts';
  import Tile from './Tile.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
</script>

<Tile title={SLIDES_TEXT.tiles.weekdays}><strong>{fmtWeekday(stats.busiestWeekday.weekday)}</strong></Tile>

<style>
  strong { font-size: 1.4rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); text-transform: capitalize; }
</style>
