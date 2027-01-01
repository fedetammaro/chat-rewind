<script lang="ts">
  import { fly } from 'svelte/transition';
  import type { YearStats } from '../../core/stats/types.ts';
  import { MESSAGES } from '../lib/copy.ts';
  import SlideFrame, { rise } from './SlideFrame.svelte';
  import { SLIDES_TEXT } from './copy.ts';

  let { stats }: { stats: YearStats } = $props();
</script>

<SlideFrame>
  <h2 in:fly|global={rise(0)}>{SLIDES_TEXT.outro(stats.year)}</h2>
  {#if stats.message}
    <p class="message" data-testid="final-message" in:fly|global={rise(1)}>{stats.message}</p>
  {/if}
  <p class="hint" in:fly|global={rise(stats.message ? 2 : 1)}>{MESSAGES.tapToContinue}</p>
</SlideFrame>

<style>
  h2 { margin: 0 0 1rem; font-size: 2.6rem; line-height: 1.1; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  .message { margin-bottom: 1.5rem; font-size: 1.2rem; line-height: 1.45; white-space: pre-line; overflow-wrap: anywhere; }
  .hint { opacity: 0.75; }
</style>
