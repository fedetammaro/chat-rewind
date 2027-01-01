import { loginAdmin } from './admin-login.ts';
import { ADMIN_PASSPHRASE, ADMIN_PASSWORD, readState } from './fixtures.ts';
import { expect, test } from './test.ts';

test('a wrong login password shows the error', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('Password').fill('nope');
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByText('Password sbagliata.')).toBeVisible();
});

test('a wrong passphrase shows the error and keeps the list hidden', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Passphrase', { exact: true }).fill('tutta un altra frase');
  await page.getByRole('button', { name: 'Sblocca' }).click();
  await expect(page.getByText('Passphrase sbagliata.')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('the list shows the seeded chats by title', async ({ page }) => {
  await loginAdmin(page);
  await expect(page.getByRole('link', { name: 'Marco' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Chat illeggibile' })).toBeVisible();
});

test('an expired admin session returns to login', async ({ page, context }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Marco' }).click();
  await expect(page).toHaveURL(`/admin/chats/${readState().chats.waPrivate.id}`);
  await context.clearCookies();
  await page.getByRole('link', { name: 'Chat' }).click();
  await expect(page.getByText('Sessione scaduta, accedi di nuovo.')).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
});

test('a failed chat fetch at unlock keeps the passphrase screen and never claims there are no chats', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Passphrase', { exact: true }).waitFor();
  await page.route('**/api/admin/chats', (r) => r.abort());
  await page.getByLabel('Passphrase', { exact: true }).fill(ADMIN_PASSPHRASE);
  await page.getByRole('button', { name: 'Sblocca' }).click();
  await expect(page.getByText('Server non raggiungibile, riprova.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sblocca' })).toBeVisible();
  await expect(page.getByText('Nessuna chat. Creane una.')).toHaveCount(0);
});

test('a failed refresh on the list never claims there are no chats, and a later success clears the error', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Marco' }).click();
  await page.route('**/api/admin/chats', (r) => r.abort());
  await page.getByRole('link', { name: 'Chat' }).click();
  await expect(page.getByText('Server non raggiungibile, riprova.')).toBeVisible();
  await expect(page.getByText('Nessuna chat. Creane una.')).toHaveCount(0);
  await page.unroute('**/api/admin/chats');
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByText('Server non raggiungibile, riprova.')).toHaveCount(0);
});

test('a chat whose key cannot be unwrapped shows the wrong passphrase error on the passphrase screen', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Passphrase', { exact: true }).waitFor();
  await page.route('**/api/admin/chats', async (route) => {
    const res = await route.fetch();
    const body = await res.json() as { chats: { adminWrappedKey: string }[] };
    const last = body.chats[body.chats.length - 1]!;
    last.adminWrappedKey = [...last.adminWrappedKey].reverse().join('');
    await route.fulfill({ response: res, json: body });
  });
  await page.getByLabel('Passphrase', { exact: true }).fill(ADMIN_PASSPHRASE);
  await page.getByRole('button', { name: 'Sblocca' }).click();
  await expect(page.getByText('Passphrase sbagliata.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sblocca' })).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
});

test('a double click on Sblocca still ends on the loaded list', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Passphrase', { exact: true }).fill(ADMIN_PASSPHRASE);
  await page.getByRole('button', { name: 'Sblocca' }).dblclick();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Marco' })).toBeVisible();
});

test('Esci logs out: the login screen shows and the admin API answers 401', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  const status = await page.evaluate(async () => (await fetch('/api/admin/chats')).status);
  expect(status).toBe(401);
});

test('the list shows readable app and type labels', async ({ page }) => {
  await loginAdmin(page);
  const row = page.getByRole('row', { name: /Marco/ });
  await expect(row).toContainText('WhatsApp');
  await expect(row).toContainText('privata');
});

test('a late list reply after logout is dropped: no stale error on the login screen', async ({ page }) => {
  // Counts list replies the page has finished handling. A 401 reply is handled in microtasks alone, so a
  // timer set when the page's fetch resolves runs after the app has reacted to it.
  await page.addInitScript(() => {
    const w = window as unknown as { listHandled: number };
    w.listHandled = 0;
    const original = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const p = original(input, init);
      if (String(input).endsWith('/api/admin/chats')) {
        const handled = (): void => { setTimeout(() => { w.listHandled++; }); };
        void p.then(handled, handled); // the app gets p itself, rejection included
      }
      return p;
    };
  });
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Marco' }).click();
  let release!: () => void;
  const held = new Promise<void>((r) => { release = r; });
  let answered!: () => void;
  const delivered = new Promise<void>((r) => { answered = r; });
  await page.route('**/api/admin/chats', async (route) => {
    await held;
    // Answered as if the server had refused it after the logout: unguarded, this would log out again with an alert.
    await route.fulfill({ status: 401, json: { error: 'unauthorized' } });
    answered();
  });
  await page.getByRole('link', { name: 'Chat', exact: true }).click(); // refetches the list: the reply is held
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.getByLabel('Password')).toBeVisible();
  const handled = await page.evaluate(() => (window as unknown as { listHandled: number }).listHandled);
  release();
  await delivered;
  await page.waitForFunction((n) => (window as unknown as { listHandled: number }).listHandled > n, handled);
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('table')).toHaveCount(0);
});
