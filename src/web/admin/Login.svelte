<script lang="ts">
  import { ADMIN } from './copy.ts';

  let { error, busy, onSubmit }: { error: string; busy: boolean; onSubmit: (password: string) => void } = $props();
  let password = $state('');
</script>

<form class="card" onsubmit={(e) => { e.preventDefault(); onSubmit(password); }}>
  <label for="pw">{ADMIN.sectionPassword}</label>
  <input id="pw" type="password" autocomplete="off" bind:value={password} />
  <button type="submit" class="primary" disabled={busy}>{ADMIN.login}</button>
  {#if error}<p role="alert">{error}</p>{/if}
</form>
