import type { Page } from '@playwright/test';
import { ADMIN_PASSPHRASE, ADMIN_PASSWORD } from './fixtures.ts';
import { expect } from './test.ts';

export async function loginAdmin(page: Page): Promise<void> {
  await page.goto('/admin');
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Passphrase', { exact: true }).fill(ADMIN_PASSPHRASE);
  await page.getByRole('button', { name: 'Sblocca' }).click();
  await expect(page.getByRole('table')).toBeVisible();
}
