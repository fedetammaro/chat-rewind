import type { Page } from '@playwright/test';
import { ADMIN } from '../src/web/admin/copy.ts';
import { readState } from './fixtures.ts';
import { loginAdmin } from './admin-login.ts';
import { expect, test } from './test.ts';

const EMPTY = "Non c'è ancora niente da vedere";
const GENERIC = 'Password sbagliata o link non valido.';

async function createViaUi(page: Page, title: string): Promise<{ link: string; password: string }> {
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill(title);
  await page.getByRole('button', { name: 'Crea' }).click();
  return shown(page);
}

async function shown(page: Page): Promise<{ link: string; password: string }> {
  const link = (await page.getByTestId('link').textContent())!;
  const password = (await page.getByTestId('password').textContent())!;
  expect(link).toContain('/r/');
  return { link, password };
}

async function friend(page: Page, link: string, password: string): Promise<void> {
  const p = await page.context().newPage();
  await p.goto(link);
  await p.getByLabel('Password').fill(password);
  await p.getByRole('button', { name: 'Apri' }).click();
  await expect(p.getByText(EMPTY)).toBeVisible();
  await p.close();
}

async function friendFails(page: Page, link: string, password: string): Promise<void> {
  const p = await page.context().newPage();
  await p.goto(link);
  await p.getByLabel('Password').fill(password);
  await p.getByRole('button', { name: 'Apri' }).click();
  await expect(p.getByText(GENERIC)).toBeVisible();
  await p.close();
}

test('creates a chat and shows its link and password', async ({ page }) => {
  let posts = 0;
  page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/admin/chats') posts++; });
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill('Prova e2e');
  await page.getByRole('button', { name: 'Crea' }).dblclick();
  await expect(page.getByTestId('link')).toContainText('/r/');
  await expect(page.getByRole('heading', { name: 'Prova e2e' })).toBeVisible();
  expect(posts).toBe(1);
});

test('the shown password opens the friend link', async ({ page }) => {
  const { link, password } = await createViaUi(page, 'Amico');
  await friend(page, link, password);
});

test('changing the password locks out the old one', async ({ page }) => {
  const { link, password } = await createViaUi(page, 'Cambio');
  await page.getByLabel('Nuova password').fill('lago cielo pane vento');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('password')).toHaveText('lago cielo pane vento');
  await friendFails(page, link, password);
  await friend(page, link, 'lago cielo pane vento');
});

test('a failed meta write after changing the password keeps the new password visible and retries', async ({ page }) => {
  const { link } = await createViaUi(page, 'Ritenta');
  await page.route('**/api/admin/chats/*/meta', (r) => r.abort());
  await page.getByLabel('Nuova password').fill('mela rossa luna mare');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByText('Password cambiata, ma non salvata: copiala e riprova.')).toBeVisible();
  await expect(page.getByTestId('retry-password')).toHaveText('mela rossa luna mare');
  await page.unroute('**/api/admin/chats/*/meta');
  await page.getByRole('button', { name: 'Riprova' }).click();
  await expect(page.getByTestId('password')).toHaveText('mela rossa luna mare');
  await friend(page, link, 'mela rossa luna mare');
});

test('a password left out of sync is flagged when the chat is reopened', async ({ page }) => {
  const { link } = await createViaUi(page, 'Sfasata');
  await page.route('**/api/admin/chats/*/meta', (r) => r.abort());
  await page.getByLabel('Nuova password').fill('mela rossa luna mare');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('retry-password')).toBeVisible();
  await page.unroute('**/api/admin/chats/*/meta');
  await page.reload();
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Sfasata', exact: true }).click();
  const alert = page.getByText(ADMIN.passwordDesync);
  await expect(alert).toBeVisible();
  await page.getByLabel('Nuova password').fill('lago cielo pane vento');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('password')).toHaveText('lago cielo pane vento');
  await expect(alert).toHaveCount(0);
  await friend(page, link, 'lago cielo pane vento');
});

test('a successful retry on an out-of-sync chat clears the alert and shows the password', async ({ page }) => {
  await createViaUi(page, 'Sfasata retry');
  await page.route('**/api/admin/chats/*/meta', (r) => r.abort());
  await page.getByLabel('Nuova password').fill('mela rossa luna mare');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('retry-password')).toBeVisible();
  await page.reload();
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Sfasata retry' }).click();
  const alert = page.getByText(ADMIN.passwordDesync);
  await expect(alert).toBeVisible();
  await page.getByLabel('Nuova password').fill('lago cielo pane vento');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('retry-password')).toBeVisible();
  await page.unroute('**/api/admin/chats/*/meta');
  await page.getByRole('button', { name: 'Riprova' }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByTestId('password')).toHaveText('lago cielo pane vento');
});

test('revoke then reissue', async ({ page }) => {
  page.on('dialog', (d) => void d.accept());
  const { link, password } = await createViaUi(page, 'Revoca');
  await page.getByRole('button', { name: 'Revoca' }).click();
  await expect(page.getByText('Link revocato')).toBeVisible();
  await friendFails(page, link, password);
  await page.getByRole('button', { name: 'Nuovo link' }).click();
  await expect(page.getByText('Link revocato')).toHaveCount(0);
  const next = await shown(page);
  expect(next.link).not.toBe(link);
  expect(next.password).toBe(password);
  await friend(page, next.link, password);
  await friendFails(page, link, password);
});

test('a retitle shows the new title', async ({ page }) => {
  await createViaUi(page, 'Vecchio');
  await page.getByLabel('Titolo', { exact: true }).fill('Nuovo');
  await page.getByRole('button', { name: 'Salva titolo' }).click();
  await expect(page.getByRole('heading', { name: 'Nuovo' })).toBeVisible();
});

test('an override shows the warning', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  const warning = page.getByText('Una password scelta a mano è più facile da indovinare. Meglio quella generata.');
  await expect(warning).toHaveCount(0);
  await page.getByLabel('Password').fill('abc');
  await expect(warning).toBeVisible();
  await page.getByRole('button', { name: 'Rigenera' }).click();
  await expect(warning).toHaveCount(0);
  await page.getByLabel('Password').fill('   ');
  await expect(page.getByRole('button', { name: 'Crea' })).toBeDisabled();
});

test('the new-chat and repair forms offer the same app and type choices', async ({ page }) => {
  const options = (id: string) => page.locator(`#${id} option`);
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await expect(options('nc-app')).toHaveText(['WhatsApp', 'Telegram']);
  await expect(options('nc-kind')).toHaveText(['Privata', 'Gruppo']);
  // Opening the shared `unreadable` seed is safe: the form is only read, never submitted.
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await page.locator(`a[href$="${readState().chats.unreadable.id}"]`).click();
  await expect(options('rp-app')).toHaveText(['WhatsApp', 'Telegram']);
  await expect(options('rp-kind')).toHaveText(['Privata', 'Gruppo']);
});

test('repairs a half-created chat', async ({ page }) => {
  // Not the shared `unreadable` seed: repairing it would break the list test in admin-session.
  const seedId = readState().chats.unreadable.id;
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill('Mezza');
  await page.route('**/api/admin/chats/*/meta', (r) => r.abort());
  await page.getByRole('button', { name: 'Crea' }).click();
  await expect(page.getByText('Server non raggiungibile, riprova.')).toBeVisible();
  await page.unroute('**/api/admin/chats/*/meta');
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await page.locator(`a:not([href$="${seedId}"])`, { hasText: 'Chat illeggibile' }).click();
  await expect(page.getByText('Questa chat non ha dati leggibili: reinserisci titolo, app e tipo. Verrà creata una nuova password.')).toBeVisible();
  await page.getByLabel('Titolo').fill('Riparata');
  await page.getByRole('button', { name: 'Ripara' }).click();
  await expect(page.getByRole('heading', { name: 'Riparata' })).toBeVisible();
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Riparata' })).toBeVisible();
});

test('an unknown chat id shows a message and a way back', async ({ page }) => {
  await loginAdmin(page);
  await page.evaluate(() => {
    history.pushState(null, '', '/admin/chats/nope');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByText(ADMIN.chatNotFound)).toBeVisible();
  await page.getByRole('link', { name: ADMIN.backToList }).click();
  await expect(page.getByRole('table')).toBeVisible();
});

test("an unreadable chat's add-year page points to the repair form", async ({ page }) => {
  await loginAdmin(page);
  const id = readState().chats.unreadable.id;
  await page.evaluate((chatId) => {
    history.pushState(null, '', `/admin/chats/${chatId}/add`);
    dispatchEvent(new PopStateEvent('popstate'));
  }, id);
  await expect(page.getByText(ADMIN.addNeedsRepair)).toBeVisible();
  await page.getByRole('link', { name: ADMIN.toChat }).click();
  await expect(page.getByText(ADMIN.repair)).toBeVisible();
});

test('the saved password stays hidden until the check confirms it', async ({ page }) => {
  await loginAdmin(page);
  await page.evaluate(() => {
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    const gate = new Promise<void>((resolve) => { (window as unknown as { release: () => void }).release = resolve; });
    (crypto.subtle as { deriveBits: unknown }).deriveBits = async (...a: Parameters<SubtleCrypto['deriveBits']>) => { await gate; return original(...a); };
  });
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Marco' })).toBeVisible();
  await expect(page.getByTestId('password')).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(page.getByTestId('password')).toHaveText(readState().chats.waPrivate.password);
});

test('a note stands in for the password while the check runs', async ({ page }) => {
  await loginAdmin(page);
  await page.evaluate(() => {
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    const gate = new Promise<void>((resolve) => { (window as unknown as { release: () => void }).release = resolve; });
    (crypto.subtle as { deriveBits: unknown }).deriveBits = async (...a: Parameters<SubtleCrypto['deriveBits']>) => { await gate; return original(...a); };
  });
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  const note = page.getByText(ADMIN.passwordChecking);
  await expect(note).toBeVisible();
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(page.getByTestId('password')).toBeVisible();
  await expect(note).toHaveCount(0);
});

test('the checking note goes away when the check fails', async ({ page }) => {
  await loginAdmin(page);
  await page.evaluate(() => {
    (crypto.subtle as { deriveBits: unknown }).deriveBits = () => Promise.reject(new TypeError('boom'));
  });
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  await expect(page.getByText(ADMIN.passwordCheckFailed)).toBeVisible();
  await expect(page.getByText(ADMIN.passwordChecking)).toHaveCount(0);
});

test('a password check that fails shows an alert and keeps the password hidden', async ({ page }) => {
  await loginAdmin(page);
  await page.evaluate(() => {
    (crypto.subtle as { deriveBits: unknown }).deriveBits = () => Promise.reject(new TypeError('boom'));
  });
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  await expect(page.getByText(ADMIN.passwordCheckFailed)).toBeVisible();
  await expect(page.getByTestId('password')).toHaveCount(0);
  await expect(page.getByText(ADMIN.passwordDesync)).toHaveCount(0);
});

test('a successful change after a failed check clears the alert', async ({ page }) => {
  await createViaUi(page, 'Controllo fallito');
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await page.evaluate(() => {
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    let first = true;
    (crypto.subtle as { deriveBits: unknown }).deriveBits = (...a: Parameters<SubtleCrypto['deriveBits']>) => {
      if (first) { first = false; return Promise.reject(new TypeError('boom')); }
      return original(...a);
    };
  });
  await page.getByRole('link', { name: 'Controllo fallito', exact: true }).click();
  const alert = page.getByText(ADMIN.passwordCheckFailed);
  await expect(alert).toBeVisible();
  await page.getByLabel('Nuova password').fill('lago cielo pane vento');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByTestId('password')).toHaveText('lago cielo pane vento');
});

test('a successful Riprova after a failed check clears the alert', async ({ page }) => {
  await createViaUi(page, 'Controllo e riprova');
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await page.evaluate(() => {
    const original = crypto.subtle.deriveBits.bind(crypto.subtle);
    let first = true;
    (crypto.subtle as { deriveBits: unknown }).deriveBits = (...a: Parameters<SubtleCrypto['deriveBits']>) => {
      if (first) { first = false; return Promise.reject(new TypeError('boom')); }
      return original(...a);
    };
  });
  await page.getByRole('link', { name: 'Controllo e riprova', exact: true }).click();
  const alert = page.getByText(ADMIN.passwordCheckFailed);
  await expect(alert).toBeVisible();
  await page.route('**/api/admin/chats/*/meta', (r) => r.abort());
  await page.getByLabel('Nuova password').fill('lago cielo pane vento');
  await page.getByRole('button', { name: 'Cambia password' }).click();
  await expect(page.getByTestId('retry-password')).toBeVisible();
  await expect(alert).toBeVisible();
  await page.unroute('**/api/admin/chats/*/meta');
  await page.getByRole('button', { name: 'Riprova' }).click();
  await expect(alert).toHaveCount(0);
  await expect(page.getByTestId('password')).toHaveText('lago cielo pane vento');
});

test('the chat page shows the app and type labels', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Gruppo Calcetto', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gruppo Calcetto' })).toBeVisible();
  await expect(page.getByText('Telegram · gruppo', { exact: true })).toBeVisible();
});
