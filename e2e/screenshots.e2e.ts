import type { Page } from '@playwright/test';
import { compareYears, computeYearStats } from '../src/core/stats/index.ts';
import type { YearStats } from '../src/core/stats/types.ts';
import { visibleSlides } from '../src/web/slides/rules.ts';
import { MESSAGES } from '../src/web/lib/copy.ts';
import { expect, test } from './test.ts';
import { readState, tgGroupExport, waPrivateExport } from './fixtures.ts';

const { waPrivate, tgGroup } = readState().chats;
const OUT = 'docs/screenshots/viewer';

// Same stats the seed uploads (e2e/seed.ts): the viewer only sees them encrypted, and the slide ids come from them.
const wa = waPrivateExport();
const wa2025 = computeYearStats(wa, 2025, 'private', { fullYear: true });
const wa2026 = computeYearStats(wa, 2026, 'private', { fullYear: false });
wa2026.previousYear = compareYears(wa2026, wa2025);
const tg2026 = computeYearStats(tgGroupExport(), 2026, 'group', { fullYear: true });

// Reduced motion keeps the frames free of mid-animation states.
test.use({ reducedMotion: 'reduce' });

/** Saves every slide and the recap of the year the viewer is currently showing. */
async function shoot(page: Page, chat: string, year: number, stats: YearStats): Promise<void> {
  const ids = visibleSlides(stats);
  const name = (n: number, id: string) => `${OUT}/${chat}-${year}-${String(n).padStart(2, '0')}-${id}.png`;
  await expect(page.getByRole('heading', { level: 1 })).toContainText(String(year)); // the intro is up
  for (const [i, id] of ids.entries()) {
    await expect(page.locator('.bars li.done')).toHaveCount(i + 1);
    await page.screenshot({ path: name(i + 1, id) });
    await page.mouse.click(350, 400);
  }
  await expect(page.getByRole('heading', { name: `Il vostro ${year} ✨` })).toBeVisible();
  await page.screenshot({ path: name(ids.length + 1, 'recap'), fullPage: true });
}

test('@screenshots whatsapp private chat, 2026 then 2025', async ({ page }) => {
  await page.goto(`/r/${waPrivate.slug}`);
  await page.getByLabel('Password').fill(waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await shoot(page, 'waPrivate', 2026, wa2026);
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await shoot(page, 'waPrivate', 2025, wa2025);
});

test('@screenshots telegram group, 2026', async ({ page }) => {
  await page.goto(`/r/${tgGroup.slug}`);
  await page.getByLabel('Password').fill(tgGroup.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await shoot(page, 'tgGroup', 2026, tg2026);
});

test('@screenshots network error notice with retry', async ({ page }) => {
  await page.route(`**/api/v/${waPrivate.slug}/unlock`, (route) => route.abort(), { times: 1 });
  await page.goto(`/r/${waPrivate.slug}`);
  await page.getByLabel('Password').fill(waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByRole('button', { name: MESSAGES.retry })).toBeVisible();
  await page.screenshot({ path: `${OUT}/notice-network-retry.png` });
});

test('@screenshots rate-limit notice with a way back', async ({ page }) => {
  await page.route(`**/api/v/${waPrivate.slug}/unlock`, (route) => route.fulfill({ status: 429, json: { error: 'rate_limited' } }), { times: 1 });
  await page.goto(`/r/${waPrivate.slug}`);
  await page.getByLabel('Password').fill(waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByText(MESSAGES.rate_limited)).toBeVisible();
  await page.screenshot({ path: `${OUT}/notice-rate-limited.png` });
});

test('@screenshots broken-year notice with a way back to the recap', async ({ page }) => {
  await page.goto(`/r/${waPrivate.slug}`);
  await page.getByLabel('Password').fill(waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  const recap = page.getByRole('heading', { name: 'Il vostro 2026 ✨' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2026'); // the intro is up
  for (let i = 0; i < 40 && !(await recap.isVisible()); i++) await page.mouse.click(350, 400);
  await page.route(`**/api/v/${waPrivate.slug}/years/2025`, (route) => route.fulfill({ status: 404, json: { error: 'not_found' } }));
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByText(MESSAGES.broken)).toBeVisible();
  await page.screenshot({ path: `${OUT}/notice-broken-year.png` });
});
