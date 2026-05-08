import { expect, test } from '@playwright/test';

test('loads the GoFit authentication screen', async ({ page }) => {
  const runtimeErrors: string[] = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      runtimeErrors.push(message.text());
    }
  });

  await page.goto('/');

  await expect(page).toHaveTitle(/Login/);
  await expect(page.getByText(/GoFit|Loading\.\.\.|Log In/).first()).toBeVisible({
    timeout: 15_000,
  });
  expect(runtimeErrors).toEqual([]);
});
