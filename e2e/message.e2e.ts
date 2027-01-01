import type { Page } from '@playwright/test';
import { expect, test } from './test.ts';
import { GROUP_MESSAGE, readState } from './fixtures.ts';
import type { State } from './fixtures.ts';

const { waPrivate, tgGroup, longYear } = readState().chats;

async function playToOutro(page: Page, chat: State['chats']['waPrivate']): Promise<void> {
  await page.goto(`/r/${chat.slug}`);
  await page.getByLabel('Password').fill(chat.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2026'); // the story is up
  const outro = page.getByRole('heading', { name: 'Questo è stato il vostro 2026.' });
  for (let i = 0; i < 40 && !(await outro.isVisible()); i++) await page.keyboard.press('ArrowRight');
  await expect(outro).toBeVisible();
}

test('the final slide shows the message as plain text with its line breaks', async ({ page }) => {
  await playToOutro(page, tgGroup);
  const msg = page.getByTestId('final-message');
  await expect(msg).toBeVisible();
  expect(await msg.innerText()).toBe(GROUP_MESSAGE);
  await expect(msg.locator('b')).toHaveCount(0);
});

test('without a message the final slide has none', async ({ page }) => {
  await playToOutro(page, waPrivate);
  await expect(page.getByTestId('final-message')).toHaveCount(0);
});

test('a long message stays inside the phone and its end can be reached', async ({ page }) => {
  await playToOutro(page, longYear);
  const msg = page.getByTestId('final-message');
  await expect(msg).toContainText('FINE');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // The frame clips overflow, so an over-wide message would never widen the document.
  expect(await msg.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  // Polled: the message is still rising while the slide comes in.
  await expect.poll(() => msg.evaluate((el) => {
    window.scrollTo(0, document.body.scrollHeight);
    return el.getBoundingClientRect().bottom <= innerHeight;
  })).toBe(true);
});

test('the recap opens at the top after scrolling a long message', async ({ page }) => {
  await playToOutro(page, longYear);
  await expect.poll(() => page.getByTestId('final-message').evaluate((el) => {
    window.scrollTo(0, document.body.scrollHeight);
    return el.getBoundingClientRect().bottom <= innerHeight;
  })).toBe(true);
  await page.mouse.click(350, 400);
  await expect(page.getByRole('heading', { name: 'Il vostro 2026 ✨' })).toBeInViewport();
});

test('a scroll on an earlier slide does not open the final slide scrolled down', async ({ page }) => {
  await page.goto(`/r/${longYear.slug}`);
  await page.getByLabel('Password').fill(longYear.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2026');
  await page.keyboard.press('ArrowRight');
  await page.mouse.move(200, 400);
  await expect.poll(async () => {
    await page.mouse.wheel(0, 300);
    return page.evaluate(() => scrollY);
  }).toBeGreaterThan(0);
  const outro = page.getByRole('heading', { name: 'Questo è stato il vostro 2026.' });
  for (let i = 0; i < 40 && !(await outro.isVisible()); i++) await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('final-message')).toContainText('FINE');
  await expect(outro).toBeInViewport();
});
