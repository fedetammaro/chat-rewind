import { readState } from './fixtures.ts';
import { loginAdmin } from './admin-login.ts';
import { expect, test } from './test.ts';

function lum(rgb: string): number {
  const [r, g, b] = (rgb.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => {
    const c = Number(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two computed `rgb(...)` colours. */
export function contrast(fg: string, bg: string): number {
  const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

test('the admin top bar shows the gradient logo and nav pills', async ({ page }) => {
  await loginAdmin(page);
  await expect(page.locator('nav').getByRole('link', { name: 'Chat' })).toHaveCSS('background-color', 'rgb(239, 234, 253)');
  await expect(page.locator('.logo')).toHaveCSS('background-image', /linear-gradient/);
});

test('focused controls show the focus ring', async ({ page }) => {
  await page.goto('/admin');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password')).toBeFocused();
  await expect(page.getByLabel('Password')).toHaveCSS('box-shadow', /rgb\(228, 220, 252\)/);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Accedi' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Accedi' })).toHaveCSS('box-shadow', /rgb\(228, 220, 252\)/);
});

test('the primary button is readable', async ({ page }) => {
  await page.goto('/admin');
  const b = page.getByRole('button', { name: 'Accedi' });
  await expect(b).toHaveCSS('background-color', 'rgb(91, 43, 224)');
  const [fg, bg] = await b.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  expect(contrast(fg!, bg!)).toBeGreaterThanOrEqual(4.5);
});

test('the login card is centred and never scrolls sideways at 800 px', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto('/admin');
  const box = await page.locator('form').boundingBox();
  expect(box!.width).toBeLessThan(500); // a card, not a full-width form
  expect(Math.abs(box!.x + box!.width / 2 - 400)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(800);
});

test('the active nav link is marked for assistive tech', async ({ page }) => {
  await loginAdmin(page);
  const nav = page.locator('nav');
  await expect(nav.getByRole('link', { name: 'Chat' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: '+ Nuova' }).click();
  await expect(nav.getByRole('link', { name: '+ Nuova' })).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Chat' })).not.toHaveAttribute('aria-current', 'page');
});

test('the list flags an unreadable chat with a text badge', async ({ page }) => {
  await loginAdmin(page);
  await expect(page.getByRole('row', { name: /Chat illeggibile/ }).locator('.badge.warn')).toHaveText('Da riparare');
  await expect(page.getByRole('row', { name: /Revocata/ }).locator('.badge.neutral')).toHaveText('Revocata');
});

test('list badges are readable', async ({ page }) => {
  await loginAdmin(page);
  for (const cls of ['wa', 'tg', 'neutral', 'warn']) {
    const [fg, bg] = await page.locator(`.badge.${cls}`).first().evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
    expect(contrast(fg!, bg!), cls).toBeGreaterThanOrEqual(4.5);
  }
});

test('the list never scrolls sideways at 800 px', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await loginAdmin(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(800);
});

test('the chat page groups its sections in the mockup order', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  const ys: number[] = [];
  for (const name of ['Link per l’amico', 'Password', 'Anni', 'Accesso']) {
    const h = page.getByRole('heading', { name, exact: true });
    await expect(h).toBeVisible();
    ys.push((await h.boundingBox())!.y);
  }
  expect(ys).toEqual([...ys].sort((a, b) => a - b));
});

test('revoke is a danger button and add year is primary', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  const revoke = page.getByRole('button', { name: 'Revoca' });
  await expect(revoke).toHaveCSS('color', 'rgb(198, 40, 40)');
  const add = page.getByRole('link', { name: '+ Aggiungi anno' });
  await expect(add).toHaveCSS('background-color', 'rgb(91, 43, 224)');
  for (const el of [revoke, add]) {
    const [fg, bg] = await el.evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
    expect(contrast(fg!, bg!)).toBeGreaterThanOrEqual(4.5);
  }
});

test('new chat and add year use card forms with a primary action', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: '+ Nuova' }).click();
  await expect(page.locator('form').first().locator('xpath=ancestor-or-self::*[contains(@class,"card")]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Crea' })).toHaveCSS('background-color', 'rgb(91, 43, 224)');
  await page.getByRole('link', { name: 'Chat', exact: true }).click();
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await expect(page.getByLabel('File').locator('xpath=ancestor::*[contains(@class,"card")]')).toHaveCount(1);
});

test('the preview close button is focusable and shows the ring', async ({ page }) => {
  await loginAdmin(page);
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles('tests/fixtures/whatsapp-year.md');
  await page.getByRole('button', { name: 'Anteprima' }).click();
  const close = page.getByRole('button', { name: 'Chiudi' });
  await expect(close).toBeVisible();
  for (let i = 0; i < 30 && !(await close.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS('box-shadow', /rgb\(228, 220, 252\)/);
});

test('focused primary buttons and links show a solid accent outline', async ({ page }) => {
  const outline = { style: 'solid', color: 'rgb(91, 43, 224)' };
  const check = async (el: ReturnType<typeof page.locator>): Promise<void> => {
    await expect(el).toBeFocused();
    await expect(el).toHaveCSS('outline-style', outline.style);
    await expect(el).toHaveCSS('outline-color', outline.color);
    expect(parseFloat(await el.evaluate((e) => getComputedStyle(e).outlineWidth))).toBeGreaterThanOrEqual(2);
  };
  await page.goto('/admin');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await check(page.getByRole('button', { name: 'Accedi' }));
  await loginAdmin(page);
  const link = page.getByRole('link', { name: 'Marco', exact: true });
  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await check(link);
});

test('admin text is normal weight and the preview keeps the viewer weight', async ({ page }) => {
  await loginAdmin(page);
  await expect(page.getByRole('cell', { name: 'privata' }).first()).toHaveCSS('font-weight', '400');
  await page.getByRole('link', { name: 'Marco', exact: true }).click();
  await page.getByRole('link', { name: '+ Aggiungi anno' }).click();
  await page.getByLabel('File').setInputFiles('tests/fixtures/whatsapp-year.md');
  await page.getByRole('button', { name: 'Anteprima' }).click();
  await expect(page.getByRole('button', { name: 'Chiudi' })).toBeVisible();
  await expect(page.locator('div.frame')).toHaveCSS('font-weight', '600');
});

test('a revoked chat that is also unreadable shows both badges', async ({ page }) => {
  // Mark the unreadable seed as revoked in the list response only, so shared state stays untouched.
  const id = readState().chats.unreadable.id;
  await page.route('**/api/admin/chats', async (route) => {
    const res = await route.fetch();
    const body = await res.json() as { chats: { id: string; revokedAt: number | null }[] };
    for (const c of body.chats) if (c.id === id) c.revokedAt = Date.now();
    await route.fulfill({ response: res, json: body });
  });
  await loginAdmin(page);
  const cell = page.getByRole('row', { name: /Chat illeggibile/ }).locator('.badge');
  await expect(cell).toHaveText(['Revocata', 'Da riparare']);
});
