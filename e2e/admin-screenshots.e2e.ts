import { ADMIN_PASSPHRASE, ADMIN_PASSWORD, readState } from './fixtures.ts';
import { ADMIN } from '../src/web/admin/copy.ts';
import { loginAdmin } from './admin-login.ts';
import { expect, test } from './test.ts';

const OUT = 'docs/screenshots/admin';

test.use({ reducedMotion: 'reduce' });

test('@screenshots admin screens', async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

  await page.goto('/admin');
  await shot('01-login');
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Passphrase', { exact: true }).fill(ADMIN_PASSPHRASE);
  await shot('02-passphrase');
  await page.getByRole('button', { name: 'Sblocca' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await shot('03-list');

  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill('Gruppo Pizza');
  await page.getByLabel('App').selectOption('telegram');
  await page.getByLabel('Tipo').selectOption('group');
  await shot('04-new-chat');
  await page.getByRole('button', { name: 'Crea' }).click();
  await expect(page.getByTestId('link')).toContainText('/r/');
  await expect(page.getByTestId('password')).toBeVisible(); // the password shows once its check answers
  await shot('05-chat');

  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles('tests/fixtures/telegram-group.json');
  await page.getByLabel('Anno', { exact: true }).selectOption('2025');
  await page.getByLabel('Sara', { exact: true }).fill('Giulia');
  await expect(page.getByText('Diventeranno una sola persona: Giulia, Sara.')).toBeVisible();
  await shot('06-add-year');

  await page.getByRole('button', { name: 'Anteprima' }).click();
  await expect(page.getByRole('button', { name: 'Chiudi' })).toBeVisible();
  // The overlay is fixed to the window, so capture the window rather than the full page.
  await page.screenshot({ path: `${OUT}/07-preview.png` });
});

test('@screenshots admin error states', async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

  await loginAdmin(page);
  await page.evaluate(() => {
    history.pushState(null, '', '/admin/chats/nope');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByText(ADMIN.chatNotFound)).toBeVisible();
  await shot('08-unknown-chat');

  await page.getByRole('link', { name: ADMIN.backToList }).click();
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill('Chat sfasata');
  await page.getByRole('button', { name: 'Crea' }).click();
  await expect(page.getByTestId('link')).toContainText('/r/');
  await page.route('**/api/admin/chats/*/meta', (r) => r.abort());
  await page.getByLabel('Nuova password').fill('mela rossa luna mare');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('retry-password')).toBeVisible();
  await page.unroute('**/api/admin/chats/*/meta');
  await page.reload();
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Chat sfasata', exact: true }).click();
  await expect(page.getByText(ADMIN.passwordDesync)).toBeVisible();
  await shot('09-password-desync');
});

test('@screenshots admin repair hint and failed password check', async ({ page }) => {
  const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });

  await loginAdmin(page);
  const id = readState().chats.unreadable.id;
  await page.evaluate((chatId) => {
    history.pushState(null, '', `/admin/chats/${chatId}/add`);
    dispatchEvent(new PopStateEvent('popstate'));
  }, id);
  await expect(page.getByText(ADMIN.addNeedsRepair)).toBeVisible();
  await shot('10-add-needs-repair');

  await page.reload();
  await loginAdmin(page);
  await page.evaluate(() => {
    (crypto.subtle as { deriveBits: unknown }).deriveBits = () => Promise.reject(new TypeError('boom'));
  });
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  await expect(page.getByText(ADMIN.passwordCheckFailed)).toBeVisible();
  await shot('11-password-check-failed');
});

test('@screenshots admin message editor', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill('Kiki ❤️');
  await page.getByRole('button', { name: 'Crea' }).click();
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles('tests/fixtures/whatsapp-year.md');
  await page.getByLabel('Anno', { exact: true }).selectOption('2026');
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();
  await page.getByRole('link', { name: '← Torna alla chat' }).click();
  await expect(page.getByTestId('password')).toBeVisible();
  await page.getByRole('button', { name: 'Messaggio finale 2026' }).click();
  await page.getByLabel('Messaggio per il 2026').fill('Grazie di tutto\nA presto 🎉');
  await page.getByRole('button', { name: 'Salva messaggio' }).click();
  await expect(page.getByRole('status')).toHaveText(ADMIN.messageSaved);
  await page.screenshot({ path: `${OUT}/12-message.png`, fullPage: true });
});

test('@screenshots admin music', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Marco', exact: true }).click(); // both seeded years have music
  await expect(page.getByTestId('password')).toBeVisible();
  await expect(page.getByText(ADMIN.musicPresent)).toHaveCount(2);
  await page.screenshot({ path: `${OUT}/13-music.png`, fullPage: true });
});
