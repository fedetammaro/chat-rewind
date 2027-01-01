<script lang="ts">
  import { normalizePassword } from '../../core/crypto/envelope.ts';
  import type { App, ChatKind } from '../../core/model.ts';
  import { APP_LABEL, KIND_OPTION } from './copy.ts';
  import PasswordField from './PasswordField.svelte';

  let { busy, onSubmit }: { busy: boolean; onSubmit: (title: string, app: App, kind: ChatKind, password: string) => void } = $props();
  let title = $state('');
  let app: App = $state('whatsapp');
  let kind: ChatKind = $state('private');
  let password = $state('');
</script>

<form class="card" onsubmit={(e) => { e.preventDefault(); onSubmit(title.trim(), app, kind, password); }}>
  <label for="nc-title">Titolo</label>
  <input id="nc-title" type="text" autocomplete="off" bind:value={title} />
  <label for="nc-app">App</label>
  <select id="nc-app" bind:value={app}>{#each Object.entries(APP_LABEL) as [v, label] (v)}<option value={v}>{label}</option>{/each}</select>
  <label for="nc-kind">Tipo</label>
  <select id="nc-kind" bind:value={kind}>{#each Object.entries(KIND_OPTION) as [v, label] (v)}<option value={v}>{label}</option>{/each}</select>
  <PasswordField id="nc-pw" label="Password" bind:value={password} />
  <button type="submit" class="primary" disabled={busy || title.trim() === '' || normalizePassword(password) === ''}>Crea</button>
</form>
