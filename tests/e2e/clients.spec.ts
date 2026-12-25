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

test('a new client leads to a new car and a new order for them', async ({
  page,
}) => {
  const lastName = `Chain${Date.now()}`;
  const plate = `CH-${Date.now()}`;
  await page.goto('clients');
  await page.getByTestId('button-client-create').click();
  await page.getByLabel('Nachname').fill(lastName);
  await page.getByLabel('Festnetz').fill('123456');
  await page.getByTestId('button-client-save').click();

  // the links open new tabs
  const carTab = page.waitForEvent('popup');
  await page.getByTestId('button-cars-card-create').click();
  const carPage = await carTab;
  await expect(carPage.getByTestId('owner-card')).toContainText(lastName);
  await carPage.getByLabel('Kennzeichen').fill(plate);
  await carPage.getByLabel('Hersteller').fill('TestMarke');
  await carPage.getByLabel('Modell').fill('TestModell');
  await carPage.getByTestId('button-car-save').click();

  const orderTab = carPage.waitForEvent('popup');
  await carPage.getByTestId('button-orders-card-create').click();
  const orderPage = await orderTab;
  await expect(orderPage.getByTestId('order-autocomplete-car')).toHaveValue(
    new RegExp(plate),
  );
  await expect(orderPage.getByTestId('order-autocomplete-client')).toHaveValue(
    new RegExp(lastName),
  );

  // from the client, the order starts with their only car
  await page.reload();
  const clientOrderTab = page.waitForEvent('popup');
  await page.getByTestId('button-orders-card-create').click();
  const clientOrderPage = await clientOrderTab;
  await expect(
    clientOrderPage.getByTestId('order-autocomplete-car'),
  ).toHaveValue(new RegExp(plate));
  await clientOrderPage.keyboard.press('Escape');
  await expect(
    clientOrderPage.getByTestId('order-autocomplete-car'),
  ).not.toBeVisible();

  // the owner finds the car
  await carPage.bringToFront();
  await carPage.goto('cars');
  await carPage
    .getByPlaceholder('Suche nach Autonummer, Kennzeichen oder Eigentümer')
    .fill(lastName);
  const carRow = carPage.getByTestId(/car-row-.*/).filter({ hasText: plate });
  await expect(carRow).toBeVisible();

  // clean up, other tests expect the seeded records on the first page
  await deleteRow(carRow);
  await carPage.goto('clients');
  await deleteRow(
    carPage.getByTestId(/client-row-.*/).filter({ hasText: lastName }),
  );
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
