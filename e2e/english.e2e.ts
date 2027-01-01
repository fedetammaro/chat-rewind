import type { Page } from '@playwright/test';
import { expect, test } from './test.ts';
import { readState } from './fixtures.ts';

// These chats were created by an Italian server: the same links and passwords must open them in English.
const { englishURL, chats: { waPrivate, tgGroup } } = readState();
test.use({ baseURL: englishURL, reducedMotion: 'reduce' });

async function open(page: Page, chat: { slug: string; password: string }): Promise<void> {
  await page.goto(`/r/${chat.slug}`);
  await page.getByLabel('Password').fill(chat.password);
  await page.getByRole('button', { name: 'Open' }).click();
}

async function expectStory(page: Page, slides: RegExp[]): Promise<void> {
  for (const [i, text] of slides.entries()) {
    await expect(page.locator('.bars li.done')).toHaveCount(i + 1);
    await expect(page.locator('.frame .content')).toHaveText(text);
    await page.mouse.click(350, 400);
  }
}

const tiles = (page: Page) => page.locator('section.tile h2');

test('a group story and recap are in English', async ({ page }) => {
  await open(page, tgGroup);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expectStory(page, [
    /^\s*Your 2026 on Telegram\s*“/,
    /, in 2026 you exchanged [\d,]+ messages\s*[\d,]+ a day on average/,
    /^\s*This is how 2026 began\s*🎤 Voice message\s*Anna · \d+ [A-Z][a-z]+, \d\d:\d\d/,
    /^\s*You usually write at around \d\d:00/,
    /^\s*Your favourite day to chat is [A-Z][a-z]+day\s*M\s*T\s*W\s*T\s*F\s*S\s*S/,
    /^\s*Your year, day by day\s*messages per day/,
    /^\s*You wrote to each other \d+ days in a row\s*From \d+ [A-Z][a-z]+ to \d+ [A-Z][a-z]+/,
    /^\s*Your busiest day was \d+ [A-Z][a-z]+\s*\d+ messages?\. It opened with:/,
    /^\s*Your favourite emoji: /,
    /^\s*The words you use most: /,
    /^\s*\S+ started \d+% of the conversations/,
    /^\s*\S+ replies the fastest: /,
    /^\s*\S+ gets the most replies: /,
    /^\s*The first message of each month\s*January/,
    /^\s*Photos, voice messages and everything else.*Voice messages.*In voice messages you talked for /s,
    /^\s*Your most used reactions: /,
    /^\s*The group leaderboard.*The chatterbox/s,
    /^\s*That was your 2026\..*tap to continue →/s,
  ]);
  await expect(page.getByRole('heading', { name: 'Your 2026 ✨' })).toBeVisible();
  await expect(tiles(page)).toHaveText([
    'Messages', 'The first message', 'Peak hour', 'Favourite day', 'Active days', 'Days in a row', 'Busiest day', 'Emoji', 'Most used word',
    'Starts most often', 'Replies the fastest', 'Most replies received', 'Months with messages', 'Photos, videos and more', 'Favourite reaction', 'Members',
  ]);
  await expect(page.getByRole('button', { name: '↻ Watch the story again' })).toBeVisible();
});

test('a private recap compares the years and notes the coverage in English', async ({ page }) => {
  await open(page, waPrivate);
  await expect(page.getByText(/^Data from 3 Feb to \d+ [A-Z][a-z]+$/)).toBeVisible();
  const recap = page.getByRole('heading', { name: 'Your 2026 ✨' });
  const seen: string[] = [];
  for (let i = 0; i < 40 && !(await recap.isVisible()); i++) {
    seen.push(await page.locator('.frame .content').innerText());
    await page.mouse.click(350, 400);
  }
  expect(seen.join('\n')).toMatch(/\d+%\s*of your messages are sent at night/);
  expect(seen.join('\n')).toMatch(/Compared with last year\s*[+-]?\d+% compared with 2025/);
  await expect(tiles(page).filter({ hasText: /^(Messages at night|Year over year)$/ })).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Mute the music' })).toBeVisible();
  await page.getByRole('group', { name: 'Year' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your 2025 on WhatsApp');
});

test('a wrong password is refused in English', async ({ page }) => {
  await open(page, { ...waPrivate, password: 'wrong' });
  await expect(page.getByRole('alert')).toHaveText('Wrong password or invalid link.');
});
