import { expect, test as setup } from '@playwright/test';

import { PASS_WORD, STORAGE_STATE, USER_NAME } from './config';

setup('log in', async ({ page }) => {
  await page.goto('login');

  await page.getByLabel('Benutzername').fill(USER_NAME);
  await page.getByLabel('Passwort').fill(PASS_WORD);
  await page.getByTestId('login-button').click();

  // not visible because of a redirect
  await expect(page.getByTestId('login-button')).not.toBeVisible();

  await page.context().storageState({ path: STORAGE_STATE });
});
