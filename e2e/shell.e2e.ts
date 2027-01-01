import { expect, test } from './test.ts';
import { readState } from './fixtures.ts';

test('serves the viewer shell under the strict CSP', async ({ page }) => {
  await page.goto(`/r/${readState().chats.waPrivate.slug}`);
  await expect(page.getByRole('heading', { name: 'Chat Rewind' })).toBeVisible();
});
