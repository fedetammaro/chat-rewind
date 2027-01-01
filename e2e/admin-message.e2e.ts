import type { Page } from '@playwright/test';
import { ADMIN } from '../src/web/admin/copy.ts';
import { loginAdmin } from './admin-login.ts';
import { expect, test } from './test.ts';

const WA = 'tests/fixtures/whatsapp-year.md';
const MESSAGE = 'Grazie di tutto\nA presto 🎉';
const OUTRO = 'Questo è stato il vostro 2026.';

async function upload(page: Page, year: number): Promise<void> {
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles(WA);
  await page.getByLabel('Anno', { exact: true }).selectOption(String(year));
  await page.getByRole('button', { name: `Carica ${year}` }).click();
  await expect(page.getByText(`${year} caricato.`)).toBeVisible();
}

async function backToChat(page: Page): Promise<void> {
  await page.getByRole('link', { name: '← Torna alla chat' }).click();
}

/** A new chat with 2026 uploaded, left on its chat page. */
async function chatWithYear(page: Page, title: string): Promise<{ link: string; password: string }> {
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill(title);
  await page.getByRole('button', { name: 'Crea' }).click();
  const link = (await page.getByTestId('link').textContent())!;
  const password = (await page.getByTestId('password').textContent())!;
  await upload(page, 2026);
  await backToChat(page);
  return { link, password };
}

async function openEditor(page: Page, year = 2026): Promise<void> {
  await page.getByRole('button', { name: `Messaggio finale ${year}` }).click();
}

async function save(page: Page, text: string): Promise<void> {
  await page.getByLabel('Messaggio per il 2026').fill(text);
  await page.getByRole('button', { name: 'Salva messaggio' }).click();
}

async function playTo(p: Page, name: string): Promise<void> {
  const h = p.getByRole('heading', { name });
  for (let i = 0; i < 40 && !(await h.isVisible()); i++) await p.keyboard.press('ArrowRight');
  await expect(h).toBeVisible();
}

async function friendOutro(page: Page, { link, password }: { link: string; password: string }): Promise<Page> {
  const p = await page.context().newPage();
  await p.goto(link);
  await p.getByLabel('Password').fill(password);
  await p.getByRole('button', { name: 'Apri' }).click();
  await p.getByRole('button', { name: 'Avanti' }).waitFor({ state: 'attached' });
  await playTo(p, OUTRO);
  return p;
}

async function previewOutro(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Anteprima' }).click();
  await expect(page.getByRole('button', { name: 'Chiudi' })).toBeVisible();
  await playTo(page, OUTRO);
}

test('the message is saved, previewed and seen by the friend', async ({ page }) => {
  const chat = await chatWithYear(page, 'Grazie');
  await openEditor(page);
  await expect(page.getByRole('button', { name: 'Rimuovi messaggio' })).toHaveCount(0);
  await save(page, `  ${MESSAGE}\n`);
  await expect(page.getByRole('status')).toHaveText('Messaggio salvato.');
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveValue(MESSAGE);
  await expect(page.getByRole('button', { name: 'Rimuovi messaggio' })).toBeVisible();

  await previewOutro(page);
  expect(await page.getByTestId('final-message').innerText()).toBe(MESSAGE);

  const p = await friendOutro(page, chat);
  expect(await p.getByTestId('final-message').innerText()).toBe(MESSAGE);
});

test('uploading the year again keeps the message', async ({ page }) => {
  page.on('dialog', (d) => { void d.accept(); });
  const chat = await chatWithYear(page, 'Ricarica');
  await openEditor(page);
  await save(page, MESSAGE);
  await expect(page.getByRole('status')).toHaveText('Messaggio salvato.');

  await upload(page, 2026);
  await previewOutro(page); // the add page preview carries it too
  await expect(page.getByTestId('final-message')).toContainText('Grazie di tutto');

  const p = await friendOutro(page, chat);
  expect(await p.getByTestId('final-message').innerText()).toBe(MESSAGE);
});

test('a failed read of the stored message stops the upload', async ({ page }) => {
  page.on('dialog', (d) => { void d.accept(); });
  await chatWithYear(page, 'Lettura fallita');
  const puts: string[] = [];
  page.on('request', (r) => { if (r.method() === 'PUT' && r.url().includes('/years/')) puts.push(r.url()); });
  await page.route('**/years/2026', (r) => r.abort());
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles(WA);
  await page.getByLabel('Anno', { exact: true }).selectOption('2026');
  await page.getByRole('button', { name: 'Carica 2026' }).click();
  await expect(page.getByRole('alert')).toHaveText(ADMIN.network);
  await expect(page.getByRole('button', { name: 'Carica 2026' })).toBeEnabled();
  expect(puts).toEqual([]);
});

test('the message can be removed', async ({ page }) => {
  const chat = await chatWithYear(page, 'Rimozione');
  await openEditor(page);
  await save(page, MESSAGE);
  page.on('dialog', (d) => { void d.accept(); });
  await page.getByRole('button', { name: 'Rimuovi messaggio' }).click();
  await expect(page.getByRole('status')).toHaveText('Messaggio rimosso.');
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Rimuovi messaggio' })).toHaveCount(0);

  const p = await friendOutro(page, chat);
  await expect(p.getByTestId('final-message')).toHaveCount(0);
});

test('another year opens its own editor without the old status', async ({ page }) => {
  await chatWithYear(page, 'Due anni');
  await upload(page, 2025);
  await backToChat(page);
  await openEditor(page);
  await save(page, MESSAGE);
  await expect(page.getByRole('status')).toHaveText('Messaggio salvato.');
  await openEditor(page, 2025);
  await expect(page.getByLabel('Messaggio per il 2025')).toHaveValue('');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('a failed save keeps the typed text', async ({ page }) => {
  await chatWithYear(page, 'Errore');
  await openEditor(page);
  await page.route('**/years/2026', (r) => (r.request().method() === 'PUT' ? r.abort() : r.continue()));
  await save(page, MESSAGE);
  await expect(page.getByRole('alert')).toHaveText(ADMIN.network);
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveValue(MESSAGE);
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('the message never leaves the browser in clear', async ({ page }) => {
  const bodies: string[] = [];
  page.on('request', (r) => { if (r.method() === 'PUT') bodies.push(r.postData() ?? ''); });
  await chatWithYear(page, 'Segreto');
  await openEditor(page);
  const before = bodies.length;
  await save(page, MESSAGE);
  await expect(page.getByRole('status')).toHaveText('Messaggio salvato.');
  expect(bodies.length).toBeGreaterThan(before);
  expect(bodies.filter((b) => b.includes('Grazie di tutto'))).toEqual([]);
});

test('pressing the button of the open year keeps the unsaved draft', async ({ page }) => {
  await chatWithYear(page, 'Bozza');
  await openEditor(page);
  await page.getByLabel('Messaggio per il 2026').fill('bozza non salvata');
  await openEditor(page);
  await expect(page.getByRole('button', { name: 'Messaggio finale 2026' })).toBeEnabled();
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveValue('bozza non salvata');
});

test('removing asks first, and dismissing keeps the message', async ({ page }) => {
  await chatWithYear(page, 'Conferma');
  await openEditor(page);
  await save(page, MESSAGE);
  await expect(page.getByRole('status')).toHaveText('Messaggio salvato.');
  const puts: string[] = [];
  page.on('request', (r) => { if (r.method() === 'PUT') puts.push(r.url()); });
  const dialogs: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.dismiss(); });
  await page.getByRole('button', { name: 'Rimuovi messaggio' }).click();
  expect(dialogs).toEqual(['Rimuovere il messaggio finale?']);
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveValue(MESSAGE);
  await expect(page.getByRole('button', { name: 'Rimuovi messaggio' })).toBeEnabled();
  expect(puts).toEqual([]);
});

test('a blank text cannot be saved', async ({ page }) => {
  await chatWithYear(page, 'Bianco');
  await openEditor(page);
  const button = page.getByRole('button', { name: 'Salva messaggio' });
  await expect(button).toBeDisabled();
  await page.getByLabel('Messaggio per il 2026').fill('  \n ');
  await expect(button).toBeDisabled();
  await page.getByLabel('Messaggio per il 2026').fill('ciao');
  await expect(button).toBeEnabled();
});

test('the limit is written under the textarea and describes it', async ({ page }) => {
  await chatWithYear(page, 'Limite');
  await openEditor(page);
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveAccessibleDescription('Massimo 500 caratteri.');
});

test('typing clears the saved status', async ({ page }) => {
  await chatWithYear(page, 'Stato');
  await openEditor(page);
  await save(page, MESSAGE);
  await expect(page.getByRole('status')).toHaveText('Messaggio salvato.');
  await page.getByLabel('Messaggio per il 2026').press('x');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('a tap on a scrolled long message in the preview goes on to the recap', async ({ page }) => {
  await chatWithYear(page, 'Lungo');
  await openEditor(page);
  await save(page, `${'riga\n'.repeat(99)}FINE`);
  await expect(page.getByRole('status')).toHaveText('Messaggio salvato.');
  await previewOutro(page);
  const frame = page.locator('.overlay > .frame');
  // Polled: the message is still rising while the slide comes in.
  await expect.poll(() => page.getByTestId('final-message').evaluate((el) => {
    const f = el.closest('.overlay > .frame')!;
    f.scrollTop = f.scrollHeight;
    return el.getBoundingClientRect().bottom <= innerHeight;
  })).toBe(true);
  const box = (await frame.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height - 60);
  await expect(page.getByRole('heading', { name: 'Il vostro 2026 ✨' })).toBeInViewport();
});
