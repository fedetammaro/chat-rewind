import type { Page } from '@playwright/test';
import { expect, test } from './test.ts';
import { readState } from './fixtures.ts';
import type { State } from './fixtures.ts';
import { MESSAGES } from '../src/web/lib/copy.ts';

const { waPrivate, tgGroup } = readState().chats;
const MUSIC = '**/years/*/music';
const audio = (page: Page) => page.locator('audio');
const muteButton = (page: Page) => page.getByRole('button', { name: MESSAGES.muteMusic });
const unmuteButton = (page: Page) => page.getByRole('button', { name: MESSAGES.unmuteMusic });
const anyMusicButton = (page: Page) => page.getByRole('button', { name: /la musica$/ });
const recapHeading = (page: Page, year = 2026) => page.getByRole('heading', { name: `Il vostro ${year} ✨` });
const intro = (page: Page) => page.getByRole('heading', { level: 1 });
const paused = (page: Page) => audio(page).evaluate((a: HTMLAudioElement) => a.paused);
const tap = (page: Page) => page.mouse.click(350, 400);

async function open(page: Page, chat: State['chats']['waPrivate'] = waPrivate): Promise<void> {
  await page.goto(`/r/${chat.slug}`);
  await page.getByLabel('Password').fill(chat.password);
  await page.getByRole('button', { name: 'Apri' }).click();
  await expect(intro(page)).toContainText('2026');
}

async function playToRecap(page: Page, year = 2026): Promise<void> {
  await expect(intro(page)).toContainText(String(year));
  for (let i = 0; i < 40 && !(await recapHeading(page, year).isVisible()); i++) await tap(page);
  await expect(recapHeading(page, year)).toBeVisible();
}

test('music plays through the story and the recap', async ({ page }) => {
  await open(page);
  await expect(muteButton(page)).toBeVisible();
  await tap(page);
  await expect.poll(() => paused(page)).toBe(false);
  await expect.poll(() => audio(page).evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(0);
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.loop)).toBe(true);
  await audio(page).evaluate((a) => { a.dataset.first = 'yes'; });
  await page.keyboard.press('ArrowLeft'); // back to the intro, where playToRecap starts
  await playToRecap(page);
  await expect(audio(page)).toHaveAttribute('data-first', 'yes');
  expect(await paused(page)).toBe(false);
  await page.getByRole('button', { name: MESSAGES.replay }).click();
  await expect(intro(page)).toContainText('2026');
  await expect(audio(page)).toHaveAttribute('data-first', 'yes');
});

test('play refused: the story shows, and the next tap starts the music', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLMediaElement.prototype.play;
    const w = window as unknown as { plays: number };
    w.plays = 0;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      return ++w.plays === 1 ? Promise.reject(new DOMException('no gesture', 'NotAllowedError')) : real.call(this);
    };
  });
  const errors: Error[] = [];
  page.on('pageerror', (e) => errors.push(e));
  await open(page);
  await expect.poll(() => page.evaluate(() => (window as unknown as { plays: number }).plays)).toBe(1);
  expect(await paused(page)).toBe(true);
  await tap(page);
  await expect.poll(() => paused(page)).toBe(false);
  expect(errors).toEqual([]);
});

/** play() is refused, as on a phone before a tap, until the test allows it. */
async function refusePlay(page: Page): Promise<() => Promise<void>> {
  await page.addInitScript(() => {
    const real = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      return (window as unknown as { allowPlay?: true }).allowPlay ? real.call(this) : Promise.reject(new DOMException('no gesture', 'NotAllowedError'));
    };
  });
  return () => page.evaluate(() => { (window as unknown as { allowPlay: true }).allowPlay = true; });
}

test('a touch on a recap tile starts the music, with no click', async ({ page }) => {
  const allow = await refusePlay(page);
  await open(page);
  await expect(audio(page)).toHaveCount(1);
  await playToRecap(page);
  expect(await paused(page)).toBe(true);
  await allow();
  await page.locator('.tiles > *').first().dispatchEvent('touchend');
  await expect.poll(() => paused(page)).toBe(false);
});

test('a silent button offers the music, and a touch tap starts it unmuted', async ({ page }) => {
  const allow = await refusePlay(page);
  await open(page);
  await expect(unmuteButton(page)).toBeVisible();
  await allow();
  await unmuteButton(page).tap();
  await expect(muteButton(page)).toBeVisible();
  await expect.poll(() => paused(page)).toBe(false);
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.muted)).toBe(false);
  await expect(page.locator('.bars li.done')).toHaveCount(1);
  await muteButton(page).tap();
  await expect(unmuteButton(page)).toBeVisible();
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.muted)).toBe(true);
  expect(await paused(page)).toBe(false);
});

test('the Space key on a silent button starts the music instead of muting it', async ({ page }) => {
  const allow = await refusePlay(page);
  await open(page);
  await expect(unmuteButton(page)).toBeVisible();
  await allow();
  await unmuteButton(page).focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(200); // a held key: whatever keydown started has started by now
  await page.keyboard.up('Space');
  await expect(muteButton(page)).toBeVisible();
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.muted)).toBe(false);
});

test('leaving a year stops its audio, not only removes it', async ({ page }) => {
  await open(page);
  await expect.poll(() => paused(page)).toBe(false);
  await playToRecap(page);
  const old = (await audio(page).elementHandle())!;
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(intro(page)).toContainText('2025');
  await expect.poll(() => old.evaluate((a) => (a as HTMLAudioElement).paused)).toBe(true);
});

test('mute does not move the story and survives a change of year', async ({ page }) => {
  await open(page);
  const box = (await muteButton(page).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  const lit = page.locator('.bars li.done');
  await expect(lit).toHaveCount(1);
  await muteButton(page).click();
  await expect(unmuteButton(page)).toBeVisible();
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.muted)).toBe(true);
  await expect(lit).toHaveCount(1);
  await playToRecap(page);
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(intro(page)).toContainText('2025');
  await expect(unmuteButton(page)).toBeVisible();
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.muted)).toBe(true);
  await unmuteButton(page).press('Enter');
  await expect(muteButton(page)).toBeVisible();
  expect(await audio(page).evaluate((a: HTMLAudioElement) => a.muted)).toBe(false);
});

test('hidden page: the music pauses, and resumes on return', async ({ page }) => {
  await open(page);
  await expect.poll(() => paused(page)).toBe(false);
  const show = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await show(true);
  await expect.poll(() => paused(page)).toBe(true);
  await page.keyboard.press('Shift'); // a gesture on a hidden page does not restart it
  expect(await paused(page)).toBe(true);
  await show(false);
  await expect.poll(() => paused(page)).toBe(false);
});

test('failed load: the story plays to the recap with no button and no notice', async ({ page }) => {
  await page.route(MUSIC, (r) => r.fulfill({ status: 500, json: { error: 'internal' } }));
  const answered = page.waitForResponse(MUSIC);
  await open(page);
  await answered;
  await playToRecap(page);
  await expect(audio(page)).toHaveCount(0);
  await expect(anyMusicButton(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('slow load: the story is usable before the music arrives', async ({ page }) => {
  let release = (): void => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route(MUSIC, async (r) => { await held; await r.continue(); });
  await open(page);
  await tap(page);
  await expect(page.locator('.bars li.done')).toHaveCount(2);
  await expect(anyMusicButton(page)).toHaveCount(0);
  release();
  await expect(muteButton(page)).toBeVisible();
});

test('a load that ends after its year was left makes no audio', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { made: number; revoked: number };
    w.made = 0; w.revoked = 0;
    const make = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (b) => { w.made++; return make(b); };
    URL.revokeObjectURL = (u) => { w.revoked++; revoke(u); };
    // As when the bytes are already in and being decrypted: an abort is too late, only the component's guard is left.
    AbortController.prototype.abort = () => {};
  });
  const counts = () => page.evaluate(() => {
    const { made, revoked } = window as unknown as { made: number; revoked: number };
    return { made, revoked };
  });
  let release = (): void => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/years/2026/music', async (r) => { await held; await r.continue(); });
  await open(page);
  await playToRecap(page);
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect(muteButton(page)).toBeVisible();
  const late = page.waitForResponse('**/years/2026/music');
  release();
  await (await late).finished();
  await page.waitForTimeout(200); // the bytes are decrypted after the response
  expect(await counts()).toEqual({ made: 1, revoked: 0 });
  await playToRecap(page, 2025);
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2026' }).click();
  await expect(intro(page)).toContainText('2026');
  await expect(muteButton(page)).toBeVisible();
  expect(await counts()).toEqual({ made: 2, revoked: 1 });
});

test('leaving a year aborts its download', async ({ page }) => {
  let release = (): void => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route('**/years/2026/music', async (r) => { await held; await r.abort(); });
  const aborted: string[] = [];
  page.on('requestfailed', (r) => aborted.push(r.url()));
  const asked = page.waitForRequest('**/years/2026/music');
  await open(page);
  await asked;
  await playToRecap(page);
  expect(aborted).toEqual([]);
  await page.getByRole('group', { name: 'Anno' }).getByRole('button', { name: '2025' }).click();
  await expect.poll(() => aborted).toEqual([expect.stringContaining('/years/2026/music')]);
  await expect(page.getByRole('alert')).toHaveCount(0);
  release();
});

test('no music: nothing is requested and there is no button', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().endsWith('/music')) asked.push(r.url()); });
  await open(page, tgGroup);
  await playToRecap(page);
  await expect(audio(page)).toHaveCount(0);
  await expect(anyMusicButton(page)).toHaveCount(0);
  expect(asked).toEqual([]);
});
