<script lang="ts">
  import type { YearInfo } from './flow.ts';
  import { MESSAGES } from '../lib/copy.ts';

  let { years, current, onPick }: { years: YearInfo[]; current: number; onPick: (y: number) => void } = $props();
</script>

<div role="group" aria-label={MESSAGES.year}>
  {#each years as { year } (year)}
    <button type="button" aria-pressed={year === current} onclick={() => onPick(year)}>{year}</button>
  {/each}
</div>

<style>
  div { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; margin: 0 0 1.5rem; }
  button { font: inherit; font-weight: var(--weight-bold); padding: 0.4rem 1rem; border: 1px solid #fff; border-radius: 999px; background: transparent; color: #fff; cursor: pointer; }
  button[aria-pressed='true'] { background: #fff; color: #5b2be0; }
</style>
