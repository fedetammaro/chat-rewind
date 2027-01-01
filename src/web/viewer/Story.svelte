<script lang="ts">
  import type { YearStats } from '../../core/stats/types.ts';
  import { SLIDES } from '../slides/components.ts';
  import { visibleSlides } from '../slides/rules.ts';
  import { MESSAGES } from '../lib/copy.ts';

  let { stats, onDone }: { stats: YearStats; onDone: () => void } = $props();
  const ids = $derived(visibleSlides(stats).filter((id) => SLIDES[id] !== undefined));
  let index = $state(0);
  const Current = $derived(SLIDES[ids[index]!]!.Slide);

  const prev = (): void => { index = Math.max(0, index - 1); };
  const next = (): void => { if (index >= ids.length - 1) onDone(); else index += 1; };

  function tap(e: MouseEvent): void {
    if (e.detail === 0) return next(); // keyboard activation has no pointer position
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - box.left < box.width / 3) prev(); else next();
  }
  function key(e: KeyboardEvent): void {
    if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') prev();
  }
</script>

<svelte:window onkeydown={key} />

<div class="story">
  {#key index}<Current {stats} />{/key}
  <ol class="bars" aria-hidden="true">
    {#each ids as id, i (id)}<li class:done={i <= index}></li>{/each}
  </ol>
  <button class="tap" tabindex="-1" aria-hidden="true" onclick={tap}></button>
  <button class="sr" onclick={prev}>{MESSAGES.back}</button>
  <button class="sr" onclick={next}>{MESSAGES.next}</button>
</div>

<style>
  .story { position: relative; }
  .bars { position: fixed; top: 0.75rem; left: 0.75rem; right: 0.75rem; z-index: 3; display: flex; gap: 3px; margin: 0; padding: 0; list-style: none; }
  .bars li { flex: 1; height: 3px; border-radius: 2px; background: rgba(255, 255, 255, 0.3); }
  .bars li.done { background: #fff; }
  .tap { position: absolute; inset: 0; z-index: 2; background: transparent; border: 0; padding: 0; cursor: pointer; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .sr:focus { z-index: 4; width: auto; height: auto; clip-path: none; position: fixed; bottom: 1rem; left: 1rem; }
</style>
