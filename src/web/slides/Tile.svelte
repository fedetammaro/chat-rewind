<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<section class="tile">
  <h2>{title}</h2>
  {@render children()}
</section>

<style>
  .tile {
    background: var(--tile-bg);
    border: var(--tile-border);
    border-radius: var(--tile-radius);
    padding: 0.75rem 1rem;
  }
  h2 { margin: 0 0 0.25rem; font-size: 0.85rem; font-weight: var(--weight-semi); opacity: 0.85; }
</style>
