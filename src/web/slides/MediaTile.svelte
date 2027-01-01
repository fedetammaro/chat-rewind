<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtInt, mediaTotal } from '../lib/format.ts';
  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
  const total = $derived(mediaTotal(stats.media));
</script>

<Tile title="Foto, video e altro"><strong>{fmtInt(total)}</strong></Tile>

<style>
  strong { font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); overflow-wrap: anywhere; }
</style>
