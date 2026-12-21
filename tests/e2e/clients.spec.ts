import { expect, test } from '@playwright/test';

import { deleteRow, expectCardHeaderButtonsFit } from './helpers';

test('create-edit-delete-client', async ({ page }) => {
  await page.goto('clients');

  // create a new client
  const lastName = `Last${Date.now()}`;
  await page.getByTestId('button-client-create').click();

  await page.getByLabel('Vorname').fill('Test');
  await page.getByLabel('Nachname').fill(lastName);
  await page.getByLabel('PLZ').fill('12345');
  await page.getByLabel('Stadt').fill('Test City');
  await page.getByLabel('Straße').fill('Test St 10');
  await page.getByLabel('Firma').fill('Test Company');
  await page.getByLabel('Festnetz').fill('123456');
  await page.getByTestId('button-client-save').click();
  await page.keyboard.press('Escape');

  // check that the new client appears with correct data
  const row = page.getByTestId(/client-row-.*/).filter({ hasText: lastName });
  await expect(row.getByTestId(/client-name-.*/)).toHaveText(
    `Test ${lastName}`,
  );
  await expect(row.getByTestId(/client-company-.*/)).toHaveText('Test Company');

  // edit the client: change the first name
  await row.click();
  await page.getByLabel('Vorname').fill('ChangedName');
  await page.getByTestId('button-client-save').click();
  await page.keyboard.press('Escape');

  await expect(row.getByTestId(/client-name-.*/)).toHaveText(
    `ChangedName ${lastName}`,
  );

  await deleteRow(row);
});

test('client dialog cards fit on a phone', async ({ page }) => {
  await page.goto('clients');
  const row = page
    .getByTestId(/client-row-.*/)
    .filter({ hasText: 'Test First 1' });
  // the first iPhone SE and the later ones
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 667 });
    await row.click();
    await expectCardHeaderButtonsFit(page);
    await page.keyboard.press('Escape');
  }
});
