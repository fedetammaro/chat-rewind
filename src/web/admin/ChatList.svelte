<script lang="ts">
  import { LOCALE } from '../lib/lang.ts';
  import { ADMIN, APP_LABEL, KIND_LABEL } from './copy.ts';
  import type { OpenChat } from './ops.ts';
  import { routePath } from './router.ts';

  let { chats, onNavigate }: { chats: OpenChat[]; onNavigate: (path: string) => void } = $props();
  const title = (c: OpenChat): string => c.meta?.title ?? ADMIN.unreadable;
  const sorted = $derived([...chats].sort((a, b) => title(a).localeCompare(title(b), LOCALE)));
  const fmt = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Rome' });
</script>

{#if chats.length === 0}
  <p>{ADMIN.noChats}</p>
{:else}
  <div class="card"><table>
    <thead>
      <tr><th>{ADMIN.chatTitle}</th><th>{ADMIN.app}</th><th>{ADMIN.kind}</th><th>{ADMIN.years}</th><th>{ADMIN.views}</th><th>{ADMIN.lastOpened}</th><th>{ADMIN.status}</th></tr>
    </thead>
    <tbody>
      {#each sorted as c (c.summary.id)}
        {@const path = routePath({ name: 'chat', id: c.summary.id })}
        <tr>
          <td><a href={path} onclick={(e) => { e.preventDefault(); onNavigate(path); }}>{title(c)}</a></td>
          <td>{#if c.meta}<span class="badge {c.meta.app === 'whatsapp' ? 'wa' : 'tg'}">{APP_LABEL[c.meta.app]}</span>{/if}</td>
          <td>{c.meta ? KIND_LABEL[c.meta.kind] : ''}</td>
          <td>{c.summary.years.map((y) => y.year).join(', ')}</td>
          <td>{c.summary.views}</td>
          <td>{c.summary.lastViewedAt === null ? '' : fmt.format(c.summary.lastViewedAt)}</td>
          <td>
            {#if c.summary.revokedAt !== null}<span class="badge neutral">{ADMIN.revokedBadge}</span>{/if}
            {#if !c.meta}<span class="badge warn">{ADMIN.needsRepair}</span>{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table></div>
{/if}

<style>
  .card { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #fafafc; text-align: left; font-size: 12px; color: var(--muted); }
  th, td { padding: 10px 12px; border-bottom: 1px solid var(--border); }
  tbody tr:last-child td { border-bottom: 0; }
  tbody tr:hover { background: #f8f6ff; }
</style>
