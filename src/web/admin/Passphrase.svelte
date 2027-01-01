<script lang="ts">
  import { ADMIN } from './copy.ts';

  // `first`: no chat exists yet, so the passphrase is being chosen and must be typed twice.
  let { first, error, busy, onSubmit }: { first: boolean; error: string; busy: boolean; onSubmit: (passphrase: string, confirm: string) => void } = $props();
  let passphrase = $state('');
  let confirm = $state('');
</script>

<form class="card" onsubmit={(e) => { e.preventDefault(); onSubmit(passphrase, confirm); }}>
  <label for="pp">{ADMIN.passphrase}</label>
  <input id="pp" type="password" autocomplete="off" bind:value={passphrase} />
  {#if first}
    <label for="pp2">{ADMIN.repeatPassphrase}</label>
    <input id="pp2" type="password" autocomplete="off" bind:value={confirm} />
  {/if}
  <p>{ADMIN.passphraseNote}</p>
  <button type="submit" class="primary" disabled={busy}>{ADMIN.unlock}</button>
  {#if error}<p role="alert">{error}</p>{/if}
</form>
