import type { Locator, Page } from '@playwright/test';
import { computeYearStats } from '../src/core/stats/index.ts';
import { fmtDateTime, fmtDay, fmtHour, fmtInt, fmtWeekday } from '../src/web/lib/format.ts';
import { expect, test } from './test.ts';
import { readState, waPrivateExport } from './fixtures.ts';

const { waPrivate } = readState().chats;
// Mirrors e2e/seed.ts: the 2026 year of the WhatsApp private chat is a partial year.
const stats = computeYearStats(waPrivateExport(), 2026, 'private', { fullYear: false });

async function playTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 40 && !(await target.isVisible()); i++) await page.mouse.click(350, 400);
  await expect(target).toBeVisible();
}

const heading = (page: Page, name: RegExp) => page.getByRole('heading', { level: 2, name });

test.beforeEach(async ({ page }) => {
  await page.goto(`/r/${waPrivate.slug}`);
  await page.getByLabel('Password').fill(waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Federico e Marco');
});

test('time slides show the stats computed from the same fixture', async ({ page }) => {
  const first = heading(page, /iniziato così/);
  await playTo(page, first);
  await expect(page.getByText(stats.firstOfYear.text)).toBeVisible();
  await expect(page.getByText(fmtDateTime(stats.firstOfYear.ts))).toBeVisible();

  const hours = heading(page, /Di solito scrivete/);
  await playTo(page, hours);
  await expect(hours).toContainText(fmtHour(stats.busiestHour.hour));

  const weekdays = heading(page, /giorno preferito/);
  await playTo(page, weekdays);
  await expect(weekdays).toContainText(fmtWeekday(stats.busiestWeekday.weekday));

  await playTo(page, heading(page, /giorno per giorno/));
  await expect(page.locator('[data-day]')).toHaveCount(365);
  const legend = page.getByTestId('heat-legend');
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('messaggi al giorno');
  await expect(legend.locator('[data-level]').first()).toHaveText('0');
  await expect(legend.locator('[data-level]').last()).toHaveText(new RegExp(`${fmtInt(stats.busiestDay.count)}$`));
  await expect(page.getByText('Dati dal 3 feb')).toBeVisible();

  const streak = heading(page, /di fila/);
  await playTo(page, streak);
  await expect(streak).toContainText(String(stats.longestStreak.days));

  const busiest = heading(page, /giorno più intenso/);
  await playTo(page, busiest);
  await expect(busiest).toContainText(fmtDay(stats.busiestDay.date));
  await expect(page.getByText(stats.busiestDay.first.text)).toBeVisible();

  await playTo(page, heading(page, /primo messaggio di ogni mese/));
  await expect(page.locator('[data-month]')).toHaveCount(stats.firstOfMonth.filter((q) => q !== null).length);
});
