<script lang="ts">
  let { rows }: { rows: { label: string; value: string }[] } = $props();
</script>

<ul>
  {#each rows as { label, value } (label)}
    <li data-row><span>{label}</span><strong>{value}</strong></li>
  {/each}
</ul>

<style>
  ul { list-style: none; margin: 1rem 0 0; padding: 0; display: grid; gap: 0.5rem; }
  li { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px solid rgba(255, 255, 255, 0.2); padding-bottom: 0.4rem; overflow-wrap: anywhere; }
  strong { color: var(--fuchsia); font-weight: var(--weight-bold); }
</style>
