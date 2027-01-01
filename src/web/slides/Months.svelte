<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import Quote from './Quote.svelte';
  import { SLIDES_TEXT } from './copy.ts';
  import { LOCALE } from '../lib/lang.ts';

  let { stats }: { stats: YearStats } = $props();
  const monthName = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', month: 'long' });
  const cards = $derived(stats.firstOfMonth.flatMap((q, m) => (q ? [{ q, m }] : [])));
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.months}</h2>
  <div class="grid" in:fly|global={rise(1)}>
    {#each cards as { q, m }, i (m)}
      <div data-month={m}>
        <span>{monthName.format(new Date(Date.UTC(stats.year, m, 1)))}</span>
        <Quote quote={q} lines={2} compact tilt={i % 2 === 0 ? -2 : 2} />
      </div>
    {/each}
  </div>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.6rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.25rem 0.5rem; margin-top: 0.5rem; font-size: 0.8rem; }
  span { text-transform: capitalize; opacity: 0.8; }
</style>
