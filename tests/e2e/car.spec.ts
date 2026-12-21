import { expect, test } from '@playwright/test';

import { deleteRow, expectCardHeaderButtonsFit, selectOption } from './helpers';

const SEED_DATA_CLIENT_FIRST_NAME = 'Car Assignment';

test('edit-and-delete-car', async ({ page }) => {
  await page.goto('cars');

  // create a car to edit and delete
  const plate = `EDIT-${Date.now()}`;
  await page.getByTestId('button-car-create').click();

  await page.getByLabel('Kennzeichen').fill(plate);
  await page.getByLabel('Hersteller').fill('EditMarke');
  await page.getByLabel('Modell').fill('OriginalModell');

  await page.getByTestId('button-car-save').click();
  await page.keyboard.press('Escape');

  const row = page.getByTestId(/car-row-.*/).filter({ hasText: plate });
  await expect(row).toBeVisible();

  // edit: change the model field
  await row.click();
  await page.getByLabel('Modell').fill('UpdatedModell');
  await page.getByTestId('button-car-save').click();
  await page.keyboard.press('Escape');

  await expect(row.getByTestId(/car-model-.*/)).toHaveText('UpdatedModell');

  await deleteRow(row);
});

test('assign-owner-to-car-and-see-it-under-client', async ({ page }) => {
  await page.goto('cars');

  // create a new car
  const plate = `PW-${Date.now()}`;
  await page.getByTestId('button-car-create').click();

  await page.getByLabel('Kennzeichen').fill(plate);
  await page.getByLabel('Hersteller').fill('TestMarke');
  await page.getByLabel('Modell').fill('TestModell');

  // assign owner: click button, search for client, select, confirm
  await page.getByTestId('button-car-assign-owner').click();
  await selectOption(
    page.getByTestId('owner-autocomplete'),
    SEED_DATA_CLIENT_FIRST_NAME,
  );
  await page.getByTestId('button-owner-save').click();

  // the owner card should now show the client name
  await expect(page.getByTestId('owner-card')).toContainText(
    SEED_DATA_CLIENT_FIRST_NAME,
  );

  await page.getByTestId('button-car-save').click();

  // the car is listed under its owner
  await page.goto('clients');
  await page
    .getByTestId(/client-row-.*/)
    .filter({ hasText: SEED_DATA_CLIENT_FIRST_NAME })
    .click();
  await expect(page.getByText(plate)).toBeVisible();
});

test('car dialog cards fit on a phone', async ({ page }) => {
  await page.goto('cars');
  // the first iPhone SE and the later ones
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 667 });
    await page.getByTestId('button-car-create').click();
    await expectCardHeaderButtonsFit(page);
    await page.keyboard.press('Escape');
  }
});
