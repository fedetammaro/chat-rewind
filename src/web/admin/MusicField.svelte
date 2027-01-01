<script module lang="ts">
  export interface MusicNote { text: string; error: boolean }
</script>

<script lang="ts">
  import { ADMIN } from './copy.ts';

  let { year, present, busy, note, onPick, onRemove }: {
    year: number; present: boolean; busy: boolean; note: MusicNote | null; onPick: (file: File) => void; onRemove: () => void;
  } = $props();

  function pick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = ''; // so that picking the same file again fires a change
    if (file) onPick(file);
  }
</script>

<div class="row">
  <label for={`mu-${year}`}>{ADMIN.musicFor(year)}</label>
  <input id={`mu-${year}`} type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4" disabled={busy} onchange={(e) => pick(e.currentTarget)} />
  {#if present}
    <span class="note">{ADMIN.musicPresent}</span>
    <button type="button" class="danger" disabled={busy} aria-label={`${ADMIN.removeMusic} ${year}`} onclick={() => { if (confirm(ADMIN.removeMusicConfirm)) onRemove(); }}>{ADMIN.removeMusic}</button>
  {/if}
</div>
{#if note}<p role={note.error ? 'alert' : 'status'}>{note.text}</p>{/if}

<style>
  div, p { flex-basis: 100%; min-width: 0; }
  p { margin: 0; }
  span.note { margin: 0; }
</style>
