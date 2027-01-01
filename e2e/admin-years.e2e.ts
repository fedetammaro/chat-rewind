import type { Page } from '@playwright/test';
import { loginAdmin } from './admin-login.ts';
import { expect, test } from './test.ts';

const WA = 'tests/fixtures/whatsapp-year.md';
const TG = 'tests/fixtures/telegram-group.json';

async function createChat(page: Page, title: string, app: 'whatsapp' | 'telegram', kind: 'private' | 'group'): Promise<{ link: string; password: string }> {
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill(title);
  await page.getByLabel('App').selectOption(app);
  await page.getByLabel('Tipo').selectOption(kind);
  await page.getByRole('button', { name: 'Crea' }).click();
  const link = (await page.getByTestId('link').textContent())!;
  const password = (await page.getByTestId('password').textContent())!;
  return { link, password };
}

async function openAdd(page: Page, file: string, year: number): Promise<void> {
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles(file);
  await page.getByLabel('Anno', { exact: true }).selectOption(String(year));
}

async function toChatPage(page: Page, title: string): Promise<void> {
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await page.getByRole('link', { name: title }).click();
}

async function playTo(p: Page, heading: string | RegExp): Promise<void> {
  const h = p.getByRole('heading', { name: heading });
  for (let i = 0; i < 40 && !(await h.isVisible()); i++) await p.keyboard.press('ArrowRight');
  await expect(h).toBeVisible();
}

async function friend(page: Page, link: string, password: string): Promise<Page> {
  const p = await page.context().newPage();
  await p.goto(link);
  await p.getByLabel('Password').fill(password);
  await p.getByRole('button', { name: 'Apri' }).click();
  await p.getByRole('button', { name: 'Avanti' }).waitFor({ state: 'attached' });
  return p;
}

test('uploads a renamed WhatsApp year the friend sees', async ({ page }) => {
  const { link, password } = await createChat(page, 'Kiki ❤️', 'whatsapp', 'private');
  await openAdd(page, WA, 2026);
  await page.getByLabel('Tu', { exact: true }).fill('Federico');
  await page.getByLabel('Chiara', { exact: true }).fill('Kiki');
  await page.getByRole('button', { name: 'Anteprima' }).click();
  await expect(page.getByRole('heading', { level: 1 }).last()).toContainText('Kiki');
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();

  const p = await friend(page, link, password);
  await playTo(p, 'Il vostro 2026 ✨');
  const text = await p.locator('body').innerText();
  expect(text).toContain('Kiki');
  expect(text).toContain('Federico');
  expect(text).not.toContain('Chiara');
});

test('adding the previous year fills the comparison', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept(); });
  const { link, password } = await createChat(page, 'Confronto', 'whatsapp', 'private');
  await openAdd(page, WA, 2026);
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();
  await expect(page.getByText('Il confronto del 2026 usa ancora i dati vecchi')).toHaveCount(0);

  await page.getByLabel('Anno', { exact: true }).selectOption('2025');
  await page.getByRole('button', { name: 'Carica 2025' }).click();
  await expect(page.getByText('Il confronto del 2026 usa ancora i dati vecchi: ricarica anche il 2026 dal suo export.')).toBeVisible();

  await page.getByLabel('Anno', { exact: true }).selectOption('2026');
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();
  expect(dialogs).toEqual(['Il 2026 è già caricato: caricarlo di nuovo lo sostituisce.']);

  const p = await friend(page, link, password);
  await playTo(p, "Rispetto all'anno scorso");
});

test('merging two group members warns', async ({ page }) => {
  await createChat(page, 'Pizza', 'telegram', 'group');
  await openAdd(page, TG, 2025);
  await page.getByLabel('Sara', { exact: true }).fill('Giulia');
  await expect(page.getByText('Diventeranno una sola persona: Giulia, Sara.')).toBeVisible();
});

test('uploads a .txt from the phone app', async ({ page }) => {
  const { link, password } = await createChat(page, 'Chiara dal telefono', 'whatsapp', 'private');
  await openAdd(page, 'tests/fixtures/whatsapp-android.txt', 2026);
  await expect(page.getByText('Dal 2026-01-01 al 2026-03-14')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();

  const p = await friend(page, link, password);
  await playTo(p, 'Il vostro 2026 ✨');
  await expect(p.locator('section.tile', { hasText: 'Messaggi' }).first().locator('strong')).toHaveText('4');
  await expect(p.getByText('Più risposte ricevute')).toHaveCount(0); // the file has no replies
});

test('uploads the .zip from the phone app, and explains one without a chat', async ({ page }) => {
  await createChat(page, 'Chiara zippata', 'whatsapp', 'private');
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  const empty = Buffer.concat([Buffer.from('PK\x05\x06'), Buffer.alloc(18)]);
  await page.getByLabel('File').setInputFiles({ name: 'vuoto.zip', mimeType: 'application/zip', buffer: empty });
  await expect(page.getByRole('alert')).toContainText('Non trovo la chat in questo .zip');
  await page.getByLabel('File').setInputFiles('tests/fixtures/whatsapp-android.zip');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('Chiara', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();
});

test('dates that could be read both ways are pointed out', async ({ page }) => {
  await createChat(page, 'Date dubbie', 'whatsapp', 'private');
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles({ name: 'chat.txt', mimeType: 'text/plain', buffer: Buffer.from('03/04/26, 10:00 - Anna: ciao') });
  await expect(page.getByRole('alert')).toContainText('le ho lette come giorno/mese');
  await expect(page.getByText('Dal 2026-04-03 al 2026-04-03')).toBeVisible();
});

test('the wrong export is refused', async ({ page }) => {
  const puts: string[] = [];
  page.on('request', (r) => { if (r.method() === 'PUT' && r.url().includes('/years/')) puts.push(r.url()); });
  await createChat(page, 'Sbagliato', 'whatsapp', 'private');
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles(TG);
  await expect(page.getByText('Questo file non è un export di WhatsApp.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Carica/ })).toHaveCount(0);
  expect(puts).toEqual([]);
});

test('a blank name blocks upload', async ({ page }) => {
  await createChat(page, 'Vuoto', 'whatsapp', 'private');
  await openAdd(page, WA, 2026);
  await page.getByLabel('Chiara', { exact: true }).fill('  ');
  await expect(page.getByText('Ogni persona deve avere un nome.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Carica 2026' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Anteprima' })).toBeDisabled();
});

test('names are prefilled next time', async ({ page }) => {
  await createChat(page, 'Prefill', 'whatsapp', 'private');
  await openAdd(page, WA, 2026);
  await page.getByLabel('Chiara', { exact: true }).fill('Kiki');
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByText('2026 caricato.')).toBeVisible();
  await toChatPage(page, 'Prefill');
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles(WA);
  await expect(page.getByLabel('Chiara', { exact: true })).toHaveValue('Kiki');
});

test('a double click on Carica sends one PUT only', async ({ page }) => {
  const puts: string[] = [];
  page.on('request', (r) => { if (r.method() === 'PUT' && /\/years\/2026$/.test(new URL(r.url()).pathname)) puts.push(r.url()); });
  await createChat(page, 'Doppio clic', 'whatsapp', 'private');
  await openAdd(page, WA, 2026);
  await page.getByLabel('Tu', { exact: true }).fill('Federico');
  await page.getByRole('button', { name: 'Carica 2026' }).dblclick();
  await expect(page.getByText('2026 caricato.')).toBeVisible();
  expect(puts).toHaveLength(1);
});
