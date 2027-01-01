<script lang="ts">
  import { onMount } from 'svelte';
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { coverageNote } from '../lib/format.ts';
  import { MESSAGES } from '../lib/copy.ts';
  import { rise } from '../slides/SlideFrame.svelte';
  import { SLIDES } from '../slides/components.ts';
  import { hasTile, visibleSlides } from '../slides/rules.ts';
  import type { YearInfo } from './flow.ts';
  import YearPicker from './YearPicker.svelte';

  let { stats, years, onReplay, onPickYear }: { stats: YearStats; years: YearInfo[]; onReplay: () => void; onPickYear: (y: number) => void } = $props();
  const tiles = $derived(visibleSlides(stats).filter((id) => hasTile(id) && SLIDES[id]?.Tile !== undefined));
  const note = $derived(coverageNote(stats.coverage));

  let section: HTMLElement;
  // The last slide may have been scrolled; scrollIntoView also works inside the admin preview's own scroller.
  onMount(() => section.scrollIntoView());
</script>

<section class="recap" bind:this={section}>
  <div class="glow"></div>
  <div class="content">
    <h1 in:fly|global={rise(0)}>{MESSAGES.recapTitle(stats.year)}</h1>
    {#if note}<p class="note">{note}</p>{/if}
    <div class="tiles">
      {#each tiles as id (id)}
        {@const Tile = SLIDES[id]!.Tile!}
        <Tile {stats} />
      {/each}
    </div>
    {#if years.length > 1}<YearPicker {years} current={stats.year} onPick={onPickYear} />{/if}
    <button onclick={onReplay}>{MESSAGES.replay}</button>
  </div>
</section>

<style>
  .recap { position: relative; box-sizing: border-box; min-height: 100dvh; overflow: hidden; background: var(--recap-bg); padding: 2.5rem 1.25rem; }
  .glow {
    position: absolute; top: -10rem; left: 50%; width: 30rem; height: 30rem; margin-left: -15rem; border-radius: 50%;
    background: radial-gradient(circle, rgba(255, 255, 255, 0.55), transparent 65%);
    animation: pulse 4s ease-in-out infinite alternate;
  }
  @keyframes pulse { from { opacity: 0.35; } to { opacity: 0.8; } }
  @media (prefers-reduced-motion: reduce) { .glow { animation: none; opacity: 0.5; } }
  .content { position: relative; }
  h1 { margin: 0 0 0.5rem; font-size: 2.2rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
  .note { margin: 0 0 1rem; opacity: 0.85; }
  .tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; margin: 1rem 0 1.5rem; }
  button { display: block; margin: 0 auto; border: 0; border-radius: 999px; background: #fff; color: #5b2be0; font: inherit; font-weight: var(--weight-bold); padding: 0.8rem 1.6rem; cursor: pointer; }
</style>
