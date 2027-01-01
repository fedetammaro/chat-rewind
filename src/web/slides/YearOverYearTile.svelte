<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDelta, fmtYearOverYear } from '../lib/format.ts';
  import Tile from './Tile.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const prev = $derived(stats.previousYear);
  // The title already says "year over year", so a known delta is shown alone.
  const line = $derived(prev ? (prev.deltaPct === null ? fmtYearOverYear(prev, stats.year) : fmtDelta(prev.deltaPct)) : '');
</script>

<Tile title={SLIDES_TEXT.tiles.yearOverYear}><strong class:text={prev?.deltaPct === null}>{line}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: break-word; }
  .text { font-size: 1.2rem; }
</style>
