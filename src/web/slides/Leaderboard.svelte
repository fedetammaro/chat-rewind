<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { TITLE_NAMES } from '../lib/copy.ts';
  import { fmtInt } from '../lib/format.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
  const members = $derived(
    Object.entries(stats.totals.bySender).sort((a, b) => b[1] - a[1]).map(([name, count]) => {
      const title = stats.titles.find((t) => t.sender === name)?.title;
      return { name, count, title: title === undefined ? null : TITLE_NAMES[title] };
    }),
  );
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.leaderboard}</h2>
  <ol in:fly|global={rise(1)}>
    {#each members as m (m.name)}
      <li data-member>
        <span class="name">{m.name}</span>
        {#if m.title}<span class="title">{m.title}</span>{/if}
        <strong>{fmtInt(m.count)}</strong>
      </li>
    {/each}
  </ol>
</SlideFrame>

<style>
  h2 { margin: 0; font-size: 1.6rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  ol { list-style: none; margin: 1rem 0 0; padding: 0; display: grid; gap: 0.75rem; }
  li { display: grid; grid-template-columns: 1fr auto; border-bottom: 1px solid rgba(255, 255, 255, 0.2); padding-bottom: 0.5rem; }
  .name { font-weight: var(--weight-bold); font-size: 1.1rem; }
  .title { grid-row: 2; color: var(--fuchsia); font-weight: var(--weight-bold); }
  strong { grid-row: span 2; align-self: center; }
</style>
