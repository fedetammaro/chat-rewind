import { expect, test } from './test.ts';
import { readState } from './fixtures.ts';
import { MESSAGES } from '../src/web/lib/copy.ts';

const { chats } = readState();

async function attempt(page: import('@playwright/test').Page, slug: string, password: string): Promise<void> {
  await page.goto(`/r/${slug}`);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Apri' }).click();
}

test('wrong password shows the generic error and keeps the field', async ({ page }) => {
  await attempt(page, chats.waPrivate.slug, 'sbagliata-di-sicuro');
  await expect(page.getByText('Password sbagliata o link non valido.')).toBeVisible();
  const field = page.getByLabel('Password');
  await expect(field).toHaveValue('sbagliata-di-sicuro');
  await expect(field).toBeFocused();
  const sel = await field.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd, el.value.length]);
  expect(sel).toEqual([0, 'sbagliata-di-sicuro'.length, 'sbagliata-di-sicuro'.length]);
});

test('unknown, revoked, malformed and wrong-password links look identical', async ({ page }) => {
  const screens: string[] = [];
  const cases: [string, string][] = [
    ['A1b2C3d4E5f6G7h8I9j0Kl', chats.waPrivate.password],
    [chats.revoked.slug, chats.revoked.password],
    ['abc', chats.waPrivate.password],
    [chats.waPrivate.slug, 'sbagliata-di-sicuro'],
  ];
  for (const [slug, password] of cases) {
    await attempt(page, slug, password);
    await expect(page.getByText('Password sbagliata o link non valido.')).toBeVisible();
    screens.push(await page.locator('main').innerText());
  }
  expect(new Set(screens).size).toBe(1);
});

test('empty chat shows the empty state', async ({ page }) => {
  await attempt(page, chats.empty.slug, chats.empty.password);
  await expect(page.getByText('Non c\'è ancora niente da vedere')).toBeVisible();
});

test('an unexpected error while unlocking shows a notice instead of loading forever', async ({ page }) => {
  await page.goto(`/r/${chats.waPrivate.slug}`);
  await page.evaluate(() => {
    crypto.subtle.deriveBits = () => Promise.reject(new TypeError('boom'));
  });
  await page.getByLabel('Password').fill(chats.waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByText(MESSAGES.unexpected)).toBeVisible();
  await expect(page.getByText(MESSAGES.opening)).toHaveCount(0);
  await page.getByRole('button', { name: MESSAGES.retry }).click();
  await expect(page.getByLabel('Password')).toHaveValue(chats.waPrivate.password);
});

test('a network error before unlock offers a retry that keeps the password', async ({ page }) => {
  await page.route(`**/api/v/${chats.waPrivate.slug}/unlock`, (route) => route.abort(), { times: 1 });
  await attempt(page, chats.waPrivate.slug, chats.waPrivate.password);
  await expect(page.getByText(MESSAGES.network)).toBeVisible();
  await page.getByRole('button', { name: MESSAGES.retry }).click();
  await expect(page.getByLabel('Password')).toHaveValue(chats.waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2026');
});

test('the empty-chat notice has no retry', async ({ page }) => {
  await attempt(page, chats.empty.slug, chats.empty.password);
  await expect(page.getByText('Non c\'è ancora niente da vedere')).toBeVisible();
  await expect(page.getByRole('button', { name: MESSAGES.retry })).toHaveCount(0);
});

test('a notice moves focus to its button, and the retry focuses the password field', async ({ page }) => {
  await page.route(`**/api/v/${chats.waPrivate.slug}/unlock`, (route) => route.abort(), { times: 1 });
  await attempt(page, chats.waPrivate.slug, chats.waPrivate.password);
  const retry = page.getByRole('button', { name: MESSAGES.retry });
  await expect(retry).toBeFocused();
  await retry.click();
  await expect(page.getByLabel('Password')).toBeFocused();
});

test('a notice without a button moves focus to its message', async ({ page }) => {
  await attempt(page, chats.empty.slug, chats.empty.password);
  await expect(page.getByRole('status')).toBeFocused();
});

test('the rate-limit notice offers a way back, not a retry', async ({ page }) => {
  await page.route(`**/api/v/${chats.waPrivate.slug}/unlock`, (route) => route.fulfill({ status: 429, json: { error: 'rate_limited' } }), { times: 1 });
  await attempt(page, chats.waPrivate.slug, chats.waPrivate.password);
  await expect(page.getByText(MESSAGES.rate_limited)).toBeVisible();
  await expect(page.getByRole('button', { name: MESSAGES.retry })).toHaveCount(0);
  await page.getByRole('button', { name: MESSAGES.back }).click();
  await expect(page.getByLabel('Password')).toHaveValue(chats.waPrivate.password);
});
