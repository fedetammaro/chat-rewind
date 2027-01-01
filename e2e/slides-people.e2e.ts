import type { Locator, Page } from '@playwright/test';
import { compareYears, computeYearStats } from '../src/core/stats/index.ts';
import { TITLE_NAMES } from '../src/web/lib/copy.ts';
import { fmtDelta, fmtDuration } from '../src/web/lib/format.ts';
import { visibleSlides } from '../src/web/slides/rules.ts';
import { expect, test } from './test.ts';
import { readState, tgGroupExport, waPrivateExport } from './fixtures.ts';

const { waPrivate, tgGroup } = readState().chats;
// Mirrors e2e/seed.ts.
const tgStats = computeYearStats(tgGroupExport(), 2026, 'group', { fullYear: true });
const waExport = waPrivateExport();
const waStats = computeYearStats(waExport, 2026, 'private', { fullYear: false });
waStats.previousYear = compareYears(waStats, computeYearStats(waExport, 2025, 'private', { fullYear: true }));

async function open(page: Page, chat: { slug: string; password: string }): Promise<void> {
  await page.goto(`/r/${chat.slug}`);
  await page.getByLabel('Password').fill(chat.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function playTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 40 && !(await target.isVisible()); i++) await page.mouse.click(350, 400);
  await expect(target).toBeVisible();
}

const heading = (page: Page, name: RegExp) => page.getByRole('heading', { level: 2, name });

test('group story shows people, media and leaderboard slides', async ({ page }) => {
  await open(page, tgGroup);
  await expect(page.locator('.bars li')).toHaveCount(visibleSlides(tgStats).length);

  await playTo(page, heading(page, /emoji/));
  await playTo(page, heading(page, /parole/));
  await playTo(page, heading(page, /delle conversazioni/));
  await playTo(page, heading(page, /risponde più in fretta/));
  await playTo(page, heading(page, /più risposte/));

  await playTo(page, heading(page, /Foto, vocali/));
  await expect(page.getByText(fmtDuration(tgStats.media.voiceSeconds!), { exact: false })).toBeVisible();

  await playTo(page, heading(page, /reazioni/));
  await expect(page.locator('[data-row]').first()).toContainText(tgStats.reactions!.top[0]!.key);

  await playTo(page, heading(page, /classifica/));
  await expect(page.locator('[data-member]')).toHaveCount(4);
  for (const { sender, title } of tgStats.titles) {
    await expect(page.locator('[data-member]', { hasText: sender })).toContainText(TITLE_NAMES[title]);
  }
});

test('private story hides group-only slides and compares with last year', async ({ page }) => {
  await open(page, waPrivate);
  await expect(page.locator('.bars li')).toHaveCount(visibleSlides(waStats).length);

  const yoy = heading(page, /anno scorso/);
  await playTo(page, yoy);
  await expect(page.getByText(`${fmtDelta(waStats.previousYear!.deltaPct!)} rispetto al 2025`)).toBeVisible();
  // The private fixture has no media, so no voice-minutes line can exist either way.
  await expect(page.getByText(/in vocali/i)).toHaveCount(0);
  await expect(heading(page, /classifica/)).toHaveCount(0);
  await expect(heading(page, /reazioni/)).toHaveCount(0);
});
