<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { fmtDateTime, quoteText } from '../lib/format.ts';
  import Tile from './Tile.svelte';

  let { stats }: { stats: YearStats } = $props();
  const q = $derived(stats.firstOfYear);
</script>

<Tile title="Il primo messaggio"><p>«{quoteText(q)}» · {q.sender} · {fmtDateTime(q.ts)}</p></Tile>

<style>
  p { margin: 0; font-size: 0.9rem; overflow-wrap: anywhere; }
</style>
