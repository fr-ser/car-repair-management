import { expect, test } from '@playwright/test';

import { PASS_WORD, USER_NAME } from './config';

// these tests start signed out
test.use({ storageState: { cookies: [], origins: [] } });

for (const { opened, expected } of [
  { opened: '/cars', expected: '/cars' },
  { opened: '/orders/_new?source=link', expected: '/orders/_new?source=link' },
  { opened: '/', expected: '/documents' },
  { opened: '/login', expected: '/documents' },
]) {
  test(`opening ${opened} signed out leads to ${expected} after the login`, async ({
    page,
    baseURL,
  }) => {
    await page.goto(opened);
    await page.getByLabel('Benutzername').fill(USER_NAME);
    await page.getByLabel('Passwort').fill(PASS_WORD);
    await page.getByTestId('login-button').click();

    await expect(page.getByTestId('login-button')).not.toBeVisible();
    await expect(page).toHaveURL(`${baseURL}${expected}`);
  });
}
