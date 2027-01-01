import { expect, test } from './test.ts';

test('serves the admin shell under the strict CSP', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Chat Rewind · admin' })).toBeVisible();
});

test('serves the admin shell on a deep link', async ({ page }) => {
  await page.goto('/admin/chats/x');
  await expect(page.getByRole('heading', { name: 'Chat Rewind · admin' })).toBeVisible();
});
