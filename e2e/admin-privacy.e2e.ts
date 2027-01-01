import { loginAdmin } from './admin-login.ts';
import { ADMIN_PASSPHRASE, ADMIN_PASSWORD } from './fixtures.ts';
import { expect, test } from './test.ts';

test('the admin sends no plaintext and stores nothing', async ({ page, context }) => {
  const bodies: string[] = [];
  page.on('request', (r) => {
    // The login body carries ADMIN_PASSWORD by design.
    if (new URL(r.url()).pathname === '/api/admin/login') return;
    bodies.push(`${r.url()}\n${r.postData() ?? ''}`);
  });
  const visited: string[] = [];
  page.on('framenavigated', (f) => visited.push(f.url()));

  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill('Segreto Titolo');
  await page.getByRole('button', { name: 'Crea' }).click();
  const first = (await page.getByTestId('password').textContent())!;

  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles('tests/fixtures/whatsapp-year.md');
  await page.getByLabel('Anno', { exact: true }).selectOption('2026');
  await page.getByLabel('Chiara', { exact: true }).fill('Nomeprivato');
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();

  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await page.getByRole('link', { name: 'Segreto Titolo' }).click();
  const changed = 'lago cielo pane vento';
  await page.getByLabel('Nuova password').fill(changed);
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('password')).toHaveText(changed);
  await page.getByLabel('Titolo', { exact: true }).fill('Altro Segreto');
  await page.getByRole('button', { name: 'Salva titolo' }).click();
  await expect(page.getByRole('heading', { name: 'Altro Segreto' })).toBeVisible();

  expect(bodies.length).toBeGreaterThan(5);
  const markers = ['Segreto Titolo', 'Altro Segreto', 'Nomeprivato', 'Chiara', 'Pronta per il brindisi', first, changed, ADMIN_PASSPHRASE];
  for (const body of bodies.map((b) => b.toLowerCase())) {
    for (const m of markers) expect(body, m).not.toContain(m.toLowerCase());
  }

  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
  expect((await context.cookies()).map((c) => c.name)).toEqual(['rw_admin']);
  for (const url of visited.map((u) => decodeURIComponent(u).toLowerCase())) {
    for (const m of [first, changed, ADMIN_PASSPHRASE, ADMIN_PASSWORD]) expect(url).not.toContain(m.toLowerCase());
  }
});
