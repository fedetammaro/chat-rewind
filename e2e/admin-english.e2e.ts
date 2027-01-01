import { WORDS_EN } from '../src/core/crypto/wordlist-en.ts';
import { ADMIN_PASSPHRASE, ADMIN_PASSWORD, readState } from './fixtures.ts';
import { expect, test } from './test.ts';

test.use({ baseURL: readState().englishURL });

test('the admin works in English on chats created in Italian', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong password.');
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByLabel('Passphrase', { exact: true }).fill(ADMIN_PASSPHRASE);
  await expect(page.getByText('The passphrase is not case-sensitive.')).toBeVisible();
  await page.getByRole('button', { name: 'Unlock' }).click();

  await expect(page.getByRole('columnheader')).toHaveText(['Title', 'App', 'Type', 'Years', 'Views', 'Last opened', 'Status']);
  const row = (name: string) => page.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) });
  await expect(row('Gruppo Calcetto')).toContainText('group');
  await expect(row('Revocata')).toContainText('Revoked');
  await expect(row('Unreadable chat')).toContainText('Needs repair');

  await page.getByRole('link', { name: '+ New' }).click();
  await page.getByLabel('Title').fill('Pizza Friends');
  await page.getByLabel('App').selectOption('telegram');
  await expect(page.getByLabel('Type').getByRole('option')).toHaveText(['One-to-one', 'Group']);
  await page.getByLabel('Type').selectOption('group');
  const password = await page.getByLabel('Password').inputValue();
  expect(password.split(' ')).toHaveLength(4);
  expect(password.split(' ').filter((w) => !WORDS_EN.includes(w))).toEqual([]);
  await page.getByRole('button', { name: 'Create' }).click();

  await expect(page.getByTestId('password')).toHaveText(password);
  await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Link for your friend', 'Password', 'Years', 'Access']);
  await page.getByRole('link', { name: '+ Add year' }).click();
  await page.getByLabel('File').setInputFiles('tests/fixtures/whatsapp-year.md');
  await expect(page.getByRole('alert')).toHaveText('This file is not a Telegram export.');
  await page.getByLabel('File').setInputFiles('tests/fixtures/telegram-group.json');
  await page.getByLabel('Year', { exact: true }).selectOption('2025');
  await expect(page.getByLabel('Full year')).toBeVisible();
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Your 2025 on Telegram/ })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Upload 2025' }).click();
  await expect(page.getByRole('status')).toHaveText('2025 uploaded.');

  await page.getByRole('link', { name: '← Back to the chat' }).click();
  await page.getByRole('button', { name: 'Closing message 2025' }).click();
  await page.getByLabel('Message for 2025').fill('Thank you all');
  await page.getByRole('button', { name: 'Save message' }).click();
  await expect(page.getByRole('status')).toHaveText('Message saved.');
  let question = '';
  page.once('dialog', (d) => { question = d.message(); void d.accept(); });
  await page.getByRole('button', { name: 'Revoke', exact: true }).click();
  await expect(page.getByText('Link revoked')).toBeVisible();
  expect(question).toBe('Revoke the link?');
});
