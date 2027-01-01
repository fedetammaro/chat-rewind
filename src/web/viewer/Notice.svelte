<script lang="ts">
  let { message, action }: { message: string; action?: { label: string; run: () => void } } = $props();
  let text: HTMLElement | undefined = $state();
  let button: HTMLElement | undefined = $state();

  // Screen readers and keyboards land on the notice instead of the vanished screen before it.
  $effect(() => { (button ?? text)?.focus(); });
</script>

<h1>Chat Rewind</h1>
<p role="status" tabindex="-1" bind:this={text}>{message}</p>
{#if action}<button type="button" onclick={action.run} bind:this={button}>{action.label}</button>{/if}

<style>
  h1 { margin: 0 0 1rem; font-size: 2.4rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  p { margin: 0; }
  button { margin-top: 1.2rem; font: inherit; font-weight: var(--weight-bold); padding: 0.8rem 2rem; border: 0; border-radius: 999px; background: var(--lime); color: #000; cursor: pointer; }
</style>
