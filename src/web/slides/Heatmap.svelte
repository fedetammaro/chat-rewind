<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { coverageNote } from '../lib/format.ts';
  import { heatScale, type HeatLevel } from './rules.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const note = $derived(coverageNote(stats.coverage));
  const scale = $derived(heatScale(Object.values(stats.heatmap)));
  // Date.UTC handles leap years; the first weekday (Monday = 0) offsets the first column.
  const offset = $derived((new Date(Date.UTC(stats.year, 0, 1)).getUTCDay() + 6) % 7);
  const days = $derived.by(() => {
    const out: { date: string; row: number; col: number; lvl: HeatLevel }[] = [];
    for (let i = 0; new Date(Date.UTC(stats.year, 0, 1 + i)).getUTCFullYear() === stats.year; i++) {
      const date = new Date(Date.UTC(stats.year, 0, 1 + i)).toISOString().slice(0, 10);
      out.push({ date, row: ((offset + i) % 7) + 1, col: Math.floor((offset + i) / 7) + 1, lvl: scale.level(stats.heatmap[date] ?? 0) });
    }
    return out;
  });
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.heatmap}</h2>
  <div class="grid" in:fly|global={rise(1)} aria-hidden="true">
    {#each days as d (d.date)}
      <div data-day={d.date} class="cell lvl-{d.lvl}" style:grid-row={d.row} style:grid-column={d.col}></div>
    {/each}
  </div>
  <div class="legend" data-testid="heat-legend" in:fly|global={rise(2)}>
    <span class="unit">{SLIDES_TEXT.heatmapUnit}</span>
    {#each scale.legend as r (r.level)}
      <span data-level={r.level}><i class="lvl-{r.level}"></i>{r.label}</span>
    {/each}
  </div>
  {#if note}<p class="note" in:fly|global={rise(3)}>{note}</p>{/if}
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.8rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  .grid { display: grid; grid-template-rows: repeat(7, 1fr); grid-auto-columns: 1fr; gap: 2px; margin-top: 1.5rem; }
  .cell { aspect-ratio: 1; border-radius: 1px; }
  .lvl-0 { background: rgba(255, 255, 255, 0.08); }
  .lvl-1 { background: #5b2be0; }
  .lvl-2 { background: #c2259b; }
  .lvl-3 { background: #ff2d55; }
  .lvl-4 { background: #ff5a00; }
  .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.8rem; margin-top: 1rem; font-size: 0.75rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.3rem; }
  .legend .unit { flex-basis: 100%; font-size: 0.7rem; opacity: 0.6; }
  .legend i { width: 12px; height: 12px; border-radius: 2px; }
  .note { opacity: 0.7; margin-top: 1.5rem; }
</style>
