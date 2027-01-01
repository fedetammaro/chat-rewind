<script lang="ts">
  import { ADMIN } from './copy.ts';

  let { year, message, busy, onSave, onEdit }: {
    year: number; message: string; busy: boolean; onSave: (text: string) => void; onEdit: () => void;
  } = $props();

  // Writable derived: typing overrides it, and a successful save resets it to the stored text.
  let text = $derived(message);
</script>

<form onsubmit={(e) => { e.preventDefault(); onSave(text); }}>
  <label for="me-text">{ADMIN.messageFor(year)}</label>
  <textarea id="me-text" rows="5" maxlength={500} readonly={busy} aria-describedby="me-limit" bind:value={text} oninput={onEdit}></textarea>
  <p id="me-limit" class="note">{ADMIN.messageLimit}</p>
  <p class="row">
    <button type="submit" disabled={busy || text.trim() === ''}>{ADMIN.saveMessage}</button>
    {#if message}<button type="button" class="danger" disabled={busy} onclick={() => { if (confirm(ADMIN.removeMessageConfirm)) onSave(''); }}>{ADMIN.removeMessage}</button>{/if}
  </p>
</form>

<style>
  textarea { display: block; width: 100%; box-sizing: border-box; margin: 4px 0 0; resize: vertical; }
  p.row { margin-top: 8px; }
</style>
