<script lang="ts">
  import { MESSAGES } from '../lib/copy.ts';

  let { password = $bindable(), failed, note = '', refocus = false, onSubmit }: { password: string; failed: boolean; note?: string; refocus?: boolean; onSubmit: () => void } = $props();
  let input: HTMLInputElement | undefined = $state();

  // After a wrong password the field keeps its text, selected; after "Riprova" or "Indietro" it just takes focus back.
  $effect(() => { if (failed) { input?.focus(); input?.select(); } else if (refocus) input?.focus(); });
</script>

<form onsubmit={(e) => { e.preventDefault(); onSubmit(); }}>
  <h1>Chat Rewind</h1>
  <label for="pw">{MESSAGES.password}</label>
  <input id="pw" type="password" autocomplete="off" bind:value={password} bind:this={input} />
  <button type="submit">{MESSAGES.open}</button>
  {#if failed}<p role="alert">{MESSAGES.invalid}</p>{:else if note}<p role="alert">{note}</p>{/if}
</form>

<style>
  form { display: grid; gap: 0.8rem; width: min(22rem, 100%); }
  h1 { margin: 0 0 1rem; font-size: 2.4rem; font-weight: var(--weight-black); letter-spacing: var(--hero-spacing); color: var(--lime); }
  input { font: inherit; padding: 0.8rem; border-radius: var(--tile-radius); border: var(--tile-border); background: var(--tile-bg); color: var(--text); }
  button { font: inherit; font-weight: var(--weight-bold); padding: 0.8rem; border: 0; border-radius: 999px; background: var(--lime); color: #000; cursor: pointer; }
  p { margin: 0; color: var(--fuchsia); }
</style>
