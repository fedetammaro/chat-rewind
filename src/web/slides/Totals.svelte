<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { coverageNote, fmtInt, fmtPct, peopleLabel } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const note = $derived(coverageNote(stats.coverage));
  const senders = $derived(Object.entries(stats.totals.bySender).sort((a, b) => b[1] - a[1]));
  const heading = $derived(SLIDES_TEXT.totals(peopleLabel(stats), stats.year));
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>
    {heading[0]}<span class="hero">{fmtInt(stats.totals.messages)}</span>{heading[1]}
  </h2>
  <p class="perday" in:fly|global={rise(1)}>{SLIDES_TEXT.perDay(fmtInt(Math.round(stats.totals.perDay)))}</p>
  <ul in:fly|global={rise(2)}>
    {#each senders as [name, count] (name)}
      <li><span>{name}</span><strong>{fmtInt(count)} ({fmtPct(count / stats.totals.messages)})</strong></li>
    {/each}
  </ul>
  {#if note}<p class="note" in:fly|global={rise(3)}>{note}</p>{/if}
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.5rem; font-weight: var(--weight-semi); }
  .hero { display: block; color: var(--lime); font-size: 4.5rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); }
  .perday { margin: 1rem 0; font-size: 1.1rem; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
  li { display: flex; justify-content: space-between; border-bottom: 1px solid rgba(255, 255, 255, 0.2); padding-bottom: 0.4rem; }
  strong { color: var(--fuchsia); font-weight: var(--weight-bold); }
  .note { opacity: 0.7; margin-top: 1.5rem; }
</style>
