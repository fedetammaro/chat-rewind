<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtPct } from '../lib/format.ts';
  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
  const share = $derived(fmtPct(stats.nightOwl.share));
</script>

<Tile title="Messaggi di notte"><strong>{share}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: anywhere; }
</style>
