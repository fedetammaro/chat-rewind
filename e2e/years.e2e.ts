import type { Page } from '@playwright/test';
import { expect, test } from './test.ts';
import { readState } from './fixtures.ts';
import { MESSAGES } from '../src/web/lib/copy.ts';

const { waPrivate, tgGroup } = readState().chats;
const recapHeading = (page: Page, year: number) => page.getByRole('heading', { name: `Il vostro ${year} ✨` });

async function playToRecap(page: Page, year: number): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toContainText(String(year)); // the intro is up
  for (let i = 0; i < 40 && !(await recapHeading(page, year).isVisible()); i++) {
    await page.mouse.click(350, 400);
  }
  await expect(recapHeading(page, year)).toBeVisible();
}

async function toRecap(page: Page, chat: { slug: string; password: string }, year: number): Promise<void> {
  await page.goto(`/r/${chat.slug}`);
  await page.getByLabel('Password').fill(chat.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await playToRecap(page, year);
}

test('the picker switches to a full year without a coverage note', async ({ page }) => {
  await toRecap(page, waPrivate, 2026);
  const picker = page.getByRole('group', { name: 'Anno' });
  await expect(picker.getByRole('button', { name: '2026' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Dati dal/)).toBeVisible();
  await picker.getByRole('button', { name: '2025' }).click();
  await playToRecap(page, 2025);
  await expect(page.getByText(/Dati dal/)).toHaveCount(0);
});

test('a single-year chat shows no picker', async ({ page }) => {
  await toRecap(page, tgGroup, 2026);
  await expect(page.getByRole('group', { name: 'Anno' })).toHaveCount(0);
});

test('an expired session returns to the password screen', async ({ page, context }) => {
  await toRecap(page, waPrivate, 2026);
  await context.clearCookies();
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByText('Sessione scaduta, reinserisci la password')).toBeVisible();
});

test('the password field is empty after a session expires', async ({ page, context }) => {
  await toRecap(page, waPrivate, 2026);
  await context.clearCookies();
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByLabel('Password')).toHaveValue('');
});

test('a network error while opening a year offers a retry that reloads it', async ({ page }) => {
  await toRecap(page, waPrivate, 2026);
  const url = `**/api/v/${waPrivate.slug}/years/2025`;
  await page.route(url, (route) => route.abort());
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByText(MESSAGES.network)).toBeVisible();
  await page.unroute(url);
  await page.getByRole('button', { name: MESSAGES.retry }).click();
  await playToRecap(page, 2025);
  await expect(page.getByLabel('Password')).toHaveCount(0);
});

test('a broken year picked from the recap offers a way back to the recap, not a retry', async ({ page }) => {
  await toRecap(page, waPrivate, 2026);
  await page.route(`**/api/v/${waPrivate.slug}/years/2025`, (route) => route.fulfill({ status: 404, json: { error: 'not_found' } }));
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByText(MESSAGES.broken)).toBeVisible();
  await expect(page.getByRole('button', { name: MESSAGES.retry })).toHaveCount(0);
  await page.getByRole('button', { name: MESSAGES.backToRecap }).click();
  await expect(recapHeading(page, 2026)).toBeVisible();
});

test('a broken first year shows the notice with no button', async ({ page }) => {
  await page.route(`**/api/v/${waPrivate.slug}/years/2026`, (route) => route.fulfill({ status: 404, json: { error: 'not_found' } }));
  await page.goto(`/r/${waPrivate.slug}`);
  await page.getByLabel('Password').fill(waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByText(MESSAGES.broken)).toBeVisible();
  await expect(page.locator('main button')).toHaveCount(0);
});

test('a year that decrypts to the wrong shape shows the broken notice instead of a blank page', async ({ page }) => {
  await toRecap(page, waPrivate, 2026);
  await page.evaluate(() => {
    crypto.subtle.decrypt = () => Promise.resolve(new TextEncoder().encode('{"version":1,"year":2025}').buffer);
  });
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByText(MESSAGES.broken)).toBeVisible();
});
