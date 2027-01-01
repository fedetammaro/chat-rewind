import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { ADMIN } from '../src/web/admin/copy.ts';
import { MESSAGES } from '../src/web/lib/copy.ts';
import { loginAdmin } from './admin-login.ts';
import { expect, test } from './test.ts';

const WA = 'tests/fixtures/whatsapp-year.md';
const MP3 = 'tests/fixtures/silence.mp3';
const PDF = { name: 'finto.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('%PDF-1.7\nnon sono musica') };

async function upload(page: Page, year: number): Promise<void> {
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles(WA);
  await page.getByLabel('Anno', { exact: true }).selectOption(String(year));
  await page.getByRole('button', { name: `Carica ${year}` }).click();
  await expect(page.getByText(`${year} caricato.`)).toBeVisible();
  await page.getByRole('link', { name: '← Torna alla chat' }).click();
}

/** A new chat with 2026 uploaded, left on its chat page. */
async function chatWithYear(page: Page, title: string): Promise<void> {
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await page.getByLabel('Titolo').fill(title);
  await page.getByRole('button', { name: 'Crea' }).click();
  await expect(page.getByTestId('link')).toBeVisible();
  await upload(page, 2026);
}

const input = (page: Page, year = 2026) => page.getByLabel(`Musica ${year}`, { exact: true });
const removeButton = (page: Page, year = 2026) => page.getByRole('button', { name: `Rimuovi musica ${year}` });

function musicRequests(page: Page): string[] {
  const methods: string[] = [];
  page.on('request', (r) => { if (r.url().endsWith('/music')) methods.push(r.method()); });
  return methods;
}

test('music is uploaded, kept across a reload, replaced and removed', async ({ page }) => {
  const sent = musicRequests(page);
  await chatWithYear(page, 'Colonna sonora');
  await expect(input(page)).toHaveAttribute('accept', '.mp3,.m4a,audio/mpeg,audio/mp4');
  await expect(page.getByText('Musica presente')).toHaveCount(0);
  await expect(removeButton(page)).toHaveCount(0);

  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  await expect(page.getByText('Musica presente')).toBeVisible();
  await expect(input(page)).toHaveValue('');

  await loginAdmin(page); // the reload drops the key
  await page.getByRole('link', { name: 'Colonna sonora' }).click();
  await expect(page.getByText('Musica presente')).toBeVisible();

  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  await input(page).setInputFiles(MP3); // the same file again: the input was cleared
  await expect.poll(() => sent).toEqual(['PUT', 'PUT', 'PUT']);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');

  page.once('dialog', (d) => { void d.accept(); });
  await removeButton(page).click();
  await expect(page.getByRole('status')).toHaveText('Musica rimossa.');
  await expect(page.getByText('Musica presente')).toHaveCount(0);
  await expect(removeButton(page)).toHaveCount(0);

  await loginAdmin(page);
  await page.getByRole('link', { name: 'Colonna sonora' }).click();
  await expect(input(page)).toBeVisible();
  await expect(page.getByText('Musica presente')).toHaveCount(0);
});

test('removing asks first, and dismissing keeps the music', async ({ page }) => {
  const sent = musicRequests(page);
  await chatWithYear(page, 'Conferma musica');
  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  const dialogs: string[] = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.dismiss(); });
  await removeButton(page).click();
  expect(dialogs).toEqual(['Rimuovere la musica?']);
  await expect(page.getByText('Musica presente')).toBeVisible();
  expect(sent).toEqual(['PUT']);
});

test('a wrong or too large file is refused before anything is sent', async ({ page }) => {
  const sent = musicRequests(page);
  await chatWithYear(page, 'File sbagliato');
  await input(page).setInputFiles(PDF);
  await expect(page.getByRole('alert')).toHaveText('Serve un file MP3 o M4A.');
  await expect(input(page)).toHaveValue('');

  const big = Buffer.alloc(11 * 1024 * 1024);
  readFileSync(MP3).copy(big);
  await input(page).setInputFiles({ name: 'grande.mp3', mimeType: 'audio/mpeg', buffer: big });
  await expect(page.getByRole('alert')).toHaveText('Il file supera i 10 MB.');
  await expect(page.getByText('Musica presente')).toHaveCount(0);
  expect(sent).toEqual([]);

  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the status belongs to its year and goes with the next attempt', async ({ page }) => {
  await chatWithYear(page, 'Due colonne');
  await upload(page, 2025);
  const row = (year: number) => page.getByRole('listitem').filter({ has: input(page, year) });
  await input(page, 2026).setInputFiles(MP3);
  await expect(row(2026).getByRole('status')).toHaveText('Musica caricata.');
  await expect(row(2025).getByText('Musica presente')).toHaveCount(0);
  await input(page, 2025).setInputFiles(PDF);
  await expect(row(2025).getByRole('alert')).toHaveText('Serve un file MP3 o M4A.');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('an open message draft survives a music upload and removal', async ({ page }) => {
  page.on('dialog', (d) => { void d.accept(); });
  await chatWithYear(page, 'Bozza e musica');
  await page.getByRole('button', { name: 'Messaggio finale 2026' }).click();
  await page.getByLabel('Messaggio per il 2026').fill('bozza non salvata');
  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveValue('bozza non salvata');
  await removeButton(page).click();
  await expect(page.getByRole('status')).toHaveText('Musica rimossa.');
  await expect(page.getByLabel('Messaggio per il 2026')).toHaveValue('bozza non salvata');
});

test('the input is disabled while busy, and a failed upload shows only the error', async ({ page }) => {
  await chatWithYear(page, 'Errore musica');
  let release = (): void => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/music', async (r) => { await held; await r.abort(); });
  await input(page).setInputFiles(MP3);
  await expect(input(page)).toBeDisabled();
  release();
  await expect(page.getByRole('alert')).toHaveText(ADMIN.network);
  await expect(input(page)).toBeEnabled();
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByText('Musica presente')).toHaveCount(0);
});

test('a slow upload that ends after another year was added only marks its own year', async ({ page }) => {
  await chatWithYear(page, 'Upload lento');
  let release = (): void => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/music', async (r) => { await held; await r.continue(); });
  const put = page.waitForRequest('**/music');
  await input(page).setInputFiles(MP3);
  await put;
  await upload(page, 2025); // the chat page is left and mounted again meanwhile
  const done = page.waitForResponse('**/music');
  release();
  await done;
  const row = (year: number) => page.getByRole('listitem').filter({ has: input(page, year) });
  await expect(row(2026).getByText('Musica presente')).toBeVisible();
  await expect(input(page, 2025)).toBeVisible();
  await expect(row(2025).getByText('Musica presente')).toHaveCount(0);
});

test('the music row stays inside the card on a narrow window, with the note aligned', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await chatWithYear(page, 'Stretto');
  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  const past = await page.getByRole('listitem').filter({ has: input(page) }).evaluate((li) => {
    const right = li.closest('.card')!.getBoundingClientRect().right;
    return [...li.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > right).map((el) => el.outerHTML);
  });
  expect(past).toEqual([]);
  await expect(page.getByText('Musica presente')).toHaveCSS('margin-top', '0px');
});

test('the preview of a year with music has the mute button, one without has none', async ({ page }) => {
  await chatWithYear(page, 'Anteprima musicale');
  const preview = page.getByRole('button', { name: 'Anteprima' });
  const close = page.getByRole('button', { name: 'Chiudi' });
  const mute = page.getByRole('button', { name: MESSAGES.muteMusic });
  await preview.click();
  await expect(close).toBeVisible();
  await expect(page.getByRole('button', { name: /la musica$/ })).toHaveCount(0);
  await close.click();

  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  await preview.click();
  await expect(mute).toBeVisible();
  await expect.poll(() => page.locator('audio').evaluate((a: HTMLAudioElement) => a.paused)).toBe(false);
  const playing = (await page.locator('audio').elementHandle())!;
  await close.click();
  await expect(page.locator('audio')).toHaveCount(0);
  await expect.poll(() => playing.evaluate((a) => (a as HTMLAudioElement).paused)).toBe(true);

  // the same from the upload page
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles(WA);
  await page.getByLabel('Anno', { exact: true }).selectOption('2026');
  await page.getByRole('button', { name: 'Anteprima' }).click();
  await expect(mute).toBeVisible();
});

test('a preview whose music fails to load is silent, with no alert', async ({ page }) => {
  await chatWithYear(page, 'Anteprima muta');
  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
  await page.route('**/music', (r) => r.fulfill({ status: 500, json: { error: 'internal' } }));
  const answered = page.waitForResponse('**/music');
  await page.getByRole('button', { name: 'Anteprima' }).click();
  await answered;
  await expect(page.getByRole('button', { name: 'Chiudi' })).toBeVisible();
  await expect(page.locator('audio')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('an upload shows it is loading until its result', async ({ page }) => {
  await chatWithYear(page, 'Caricamento musica');
  let release = (): void => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/music', async (r) => { await held; await r.continue(); });
  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Caricamento…');
  release();
  await expect(page.getByRole('status')).toHaveText('Musica caricata.');
});

test('the loading note goes when the upload fails', async ({ page }) => {
  await chatWithYear(page, 'Caricamento fallito');
  let release = (): void => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/music', async (r) => { await held; await r.abort(); });
  await input(page).setInputFiles(MP3);
  await expect(page.getByRole('status')).toHaveText('Caricamento…');
  release();
  await expect(page.getByRole('alert')).toHaveText(ADMIN.network);
  await expect(page.getByRole('status')).toHaveCount(0);
});
