import type { Locator, Page } from '@playwright/test';
import { compareYears, computeYearStats } from '../src/core/stats/index.ts';
import { fmtDateTime, fmtDelta, fmtInt } from '../src/web/lib/format.ts';
import { expect, test } from './test.ts';
import { readState, tgGroupExport, waPrivateExport } from './fixtures.ts';

const { waPrivate, tgGroup, longYear } = readState().chats;
// Mirrors e2e/seed.ts.
const tgStats = computeYearStats(tgGroupExport(), 2026, 'group', { fullYear: true });
const waExport = waPrivateExport();
const waStats = computeYearStats(waExport, 2026, 'private', { fullYear: false });
waStats.previousYear = compareYears(waStats, computeYearStats(waExport, 2025, 'private', { fullYear: true }));

async function open(page: Page, chat: { slug: string; password: string }): Promise<void> {
  await page.goto(`/r/${chat.slug}`);
  await page.getByLabel('Password').fill(chat.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.locator('.bars')).toBeAttached(); // the story is up
}

async function playTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 40 && !(await target.isVisible()); i++) await page.mouse.click(350, 400);
  await expect(target).toBeVisible();
}

async function toRecap(page: Page, chat: { slug: string; password: string }, year: number): Promise<void> {
  await open(page, chat);
  await playTo(page, page.getByRole('heading', { name: `Il vostro ${year} ✨` }));
}

const tile = (page: Page, title: string) =>
  page.locator('section.tile', { has: page.getByRole('heading', { name: title, exact: true }) });

/** A one-word value must sit on one line: a taller box means the word was split mid-word. */
async function expectNoSplitWords(page: Page): Promise<void> {
  const split = await page.locator('.tile strong').evaluateAll((els) =>
    els.filter((el) => !/\s/.test(el.textContent!.trim()))
      .filter((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).fontSize) * 1.6)
      .map((el) => el.textContent));
  expect(split).toEqual([]);
}

test('group recap tiles show the computed values', async ({ page }) => {
  await toRecap(page, tgGroup, 2026);
  await expect(tile(page, 'Messaggi').locator('strong')).toHaveText(fmtInt(tgStats.totals.messages));
  await expect(tile(page, 'Parola più usata').locator('strong')).toHaveText(tgStats.topWords[0]!.key);
  // The fixture's first message is a caption-less voice note.
  const first = tile(page, 'Il primo messaggio');
  await expect(first).toContainText('«🎤 Vocale» · Anna');
  await expect(first).toContainText(fmtDateTime(tgStats.firstOfYear.ts));
});

test('private recap shows the year-over-year delta alone', async ({ page }) => {
  await toRecap(page, waPrivate, 2026);
  await expect(tile(page, 'Anno su anno').locator('strong')).toHaveText(fmtDelta(waStats.previousYear!.deltaPct!));
});

for (const [name, chat] of [['private', waPrivate], ['group', tgGroup]] as const) {
  test(`${name} recap keeps one-word tile values on one line`, async ({ page }) => {
    await toRecap(page, chat, 2026);
    await expectNoSplitWords(page);
  });
}

test('quote slides label caption-less media instead of showing an empty card', async ({ page }) => {
  await open(page, tgGroup);
  await playTo(page, page.getByRole('heading', { level: 2, name: /iniziato così/ }));
  await expect(page.locator('blockquote p')).toHaveText('🎤 Vocale');
  await playTo(page, page.getByRole('heading', { level: 2, name: /primo messaggio di ogni mese/ }));
  await expect(page.locator('blockquote p').first()).toHaveText('🎤 Vocale');
  await expect(page.locator('blockquote p:empty')).toHaveCount(0);
});

test('months slide stays within the screen with 12 long quotes', async ({ page }) => {
  await open(page, longYear);
  await playTo(page, page.getByRole('heading', { level: 2, name: /primo messaggio di ogni mese/ }));
  await expect(page.locator('[data-month]')).toHaveCount(12);
  // The frame is min-height 100dvh and grows with its content.
  const { frame, height } = await page.evaluate(() => ({ frame: document.querySelector('.frame')!.getBoundingClientRect().height, height: innerHeight }));
  expect(frame).toBeLessThanOrEqual(height);
});

test('a long top word fits the story hero on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await open(page, tgGroup);
  await playTo(page, page.getByRole('heading', { level: 2, name: /parole/ }));
  const fits = await page.locator('.hero').evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
});
