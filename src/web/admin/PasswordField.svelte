<script lang="ts">
  import { generatePassphrase } from '../../core/crypto/passphrase.ts';
  import { ADMIN } from './copy.ts';

  let { id, label, value = $bindable('') }: { id: string; label: string; value?: string } = $props();
  const first = generatePassphrase();
  let generated = $state(first);
  value = first;
  function regenerate(): void {
    generated = generatePassphrase();
    value = generated;
  }
</script>

<label for={id}>{label}</label>
<div class="row">
  <input {id} type="text" autocomplete="off" spellcheck="false" bind:value />
  <button type="button" onclick={regenerate}>Rigenera</button>
</div>
{#if value !== generated}<p>{ADMIN.overrideWarning}</p>{/if}
