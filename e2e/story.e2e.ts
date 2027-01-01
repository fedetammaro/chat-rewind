import type { Page } from '@playwright/test';
import { expect, test } from './test.ts';
import { readState } from './fixtures.ts';

const { waPrivate } = readState().chats;
const recapHeading = (page: Page) => page.getByRole('heading', { name: 'Il vostro 2026 ✨' });

async function open(page: Page): Promise<void> {
  await page.goto(`/r/${waPrivate.slug}`);
  await page.getByLabel('Password').fill(waPrivate.password);
  await page.getByRole('button', { name: 'Apri' }).click();
}

async function playToRecap(page: Page): Promise<void> {
  for (let i = 0; i < 40 && !(await recapHeading(page).isVisible()); i++) {
    await page.mouse.click(350, 400);
  }
  await expect(recapHeading(page)).toBeVisible();
}

test('right password plays the story then the recap', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Sto aprendo…')).toBeVisible();
  const intro = page.getByRole('heading', { level: 1 });
  await expect(intro).toContainText('Federico e Marco');
  await expect(intro).toContainText('2026');

  await page.mouse.click(350, 400);
  await expect(page.getByText(/nel 2026 vi siete scritti/)).toBeVisible();
  await page.mouse.click(20, 400); // left third
  await expect(intro).toContainText('Federico e Marco');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText(/nel 2026 vi siete scritti/)).toBeVisible();

  await playToRecap(page);
  await page.getByRole('button', { name: '↻ Rivedi la storia' }).click();
  await expect(intro).toContainText('Federico e Marco');
});

test('keyboard activation of the tap layer goes forward, not back', async ({ page }) => {
  await open(page);
  await expect(page.locator('.bars li.done')).toHaveCount(1); // the story is up
  await page.mouse.click(350, 400);
  await expect(page.locator('.bars li.done')).toHaveCount(2);
  await page.keyboard.press('Space'); // the tap button still has focus after the click
  await expect(page.locator('.bars li.done')).toHaveCount(3);
});

test('nothing is stored in the browser', async ({ page, context }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Federico e Marco');
  await playToRecap(page);
  const stored = await page.evaluate(async () => ({
    local: localStorage.length, session: sessionStorage.length, idb: (await indexedDB.databases()).length,
  }));
  expect(stored).toEqual({ local: 0, session: 0, idb: 0 });
  expect((await context.cookies()).map((c) => c.name)).toEqual(['rw_view']);
});

test('reduced motion turns animations off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Federico e Marco');
  const name = await page.locator('.blob').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(name).toBe('none');
});

test('slides rise in when motion is allowed', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Federico e Marco');
  await expect.poll(() => page.evaluate(() => document.getAnimations().some((a) => !(a instanceof CSSAnimation)))).toBe(true);
  await page.mouse.click(350, 400);
  await expect(page.getByText(/nel 2026 vi siete scritti/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getAnimations().some((a) => !(a instanceof CSSAnimation)))).toBe(true);
});
