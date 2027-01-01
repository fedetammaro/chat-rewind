<script lang="ts">
  let { error, busy, onSubmit }: { error: string; busy: boolean; onSubmit: (password: string) => void } = $props();
  let password = $state('');
</script>

<form class="card" onsubmit={(e) => { e.preventDefault(); onSubmit(password); }}>
  <label for="pw">Password</label>
  <input id="pw" type="password" autocomplete="off" bind:value={password} />
  <button type="submit" class="primary" disabled={busy}>Accedi</button>
  {#if error}<p role="alert">{error}</p>{/if}
</form>
