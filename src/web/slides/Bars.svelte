<script lang="ts">
  let { values, highlight, labels }: { values: number[]; highlight: number; labels?: string[] } = $props();
  const max = $derived(Math.max(...values, 1));
</script>

<div class="bars" aria-hidden="true">
  {#each values as v, i (i)}
    <div class="col">
      <div class="bar" class:top={i === highlight} style:height="{(v / max) * 100}%"></div>
      {#if labels}<span>{labels[i]}</span>{/if}
    </div>
  {/each}
</div>

<style>
  .bars { display: flex; align-items: flex-end; gap: 2px; height: 9rem; margin-top: 1.5rem; }
  .col { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; min-width: 0; }
  .bar { width: 100%; background: rgba(255, 255, 255, 0.35); border-radius: 3px 3px 0 0; min-height: 2px; }
  .top { background: var(--lime); }
  span { font-size: 0.7rem; opacity: 0.7; margin-top: 0.2rem; }
</style>
