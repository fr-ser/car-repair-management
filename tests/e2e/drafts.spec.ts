import { Page, expect, test } from '@playwright/test';

import { PASS_WORD, USER_NAME } from './config';
import { deleteRow, fillNewOrder } from './helpers';

const banner = (page: Page) => page.getByTestId('draft-banner');
const continueDraft = (page: Page) =>
  banner(page).getByRole('button', { name: 'Fortsetzen' }).click();

test('a new order that was left without saving can be continued', async ({
  page,
}) => {
  const title = `Draft order ${Date.now()}`;
  await fillNewOrder(page, title, '23022026');
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  await page.getByTestId('position-description-0').fill('Draft position');
  await page.goBack();
  await expect(page.getByLabel('Titel')).not.toBeVisible();

  await page.getByTestId('button-order-create').click();
  await expect(banner(page)).toContainText(title);
  await expect(page.getByLabel('Titel')).toHaveValue('');
  await continueDraft(page);

  await expect(banner(page)).not.toBeVisible();
  await expect(page.getByLabel('Titel')).toHaveValue(title);
  await expect(page.getByTestId('position-description-0')).toHaveValue(
    'Draft position',
  );

  // date, car and client are there too, so the order can be saved right away
  await page.getByTestId('button-order-save').click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  await page.keyboard.press('Escape');
  const row = page.getByTestId(/order-row-.*/).filter({ hasText: title });
  await expect(row).toHaveCount(1);

  // a saved order is not offered any more
  await page.getByTestId('button-order-create').click();
  await expect(page.getByLabel('Titel')).toBeVisible();
  await expect(banner(page)).not.toBeVisible();
  await page.keyboard.press('Escape');
  await deleteRow(row);
});

test('an aborted order is not offered again', async ({ page }) => {
  await page.goto('orders');
  await page.getByTestId('button-order-create').click();
  await page.getByLabel('Titel').fill('Aborted order');
  await page.keyboard.press('Escape');
  await page.getByTestId('confirm-dialog-button-confirm').click();
  await expect(page.getByLabel('Titel')).not.toBeVisible();

  await page.getByTestId('button-order-create').click();
  await expect(page.getByLabel('Titel')).toHaveValue('');
  await expect(banner(page)).not.toBeVisible();
});

test('a new order survives an expired login', async ({ page, context }) => {
  const title = `Expired login ${Date.now()}`;
  // the form searches the cars of the picked client with a delay; without a login this search
  // would lead to the login page before the order is saved, so it has to be done by then
  const lastSearch = page.waitForResponse((response) => {
    const { pathname, searchParams } = new URL(response.url());
    return (
      pathname === '/api/cars' &&
      searchParams.has('search') &&
      searchParams.has('clientId')
    );
  });
  await fillNewOrder(page, title, '23022026');
  await lastSearch;

  // the browser asks before it leaves the form for the login page
  page.on('dialog', (dialog) => dialog.accept());
  await context.clearCookies();
  const saveResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/orders',
  );
  await page.getByTestId('button-order-save').click();
  expect((await saveResponse).status()).toBe(401);
  await expect(page).toHaveURL(/\/login\?from=/);

  await page.getByLabel('Benutzername').fill(USER_NAME);
  await page.getByLabel('Passwort').fill(PASS_WORD);
  await page.getByTestId('login-button').click();

  await expect(page).toHaveURL(/\/orders\/_new$/);
  await continueDraft(page);
  await expect(page.getByLabel('Titel')).toHaveValue(title);
});

test('new clients and cars have drafts of their own', async ({ page }) => {
  await page.goto('clients');
  await page.getByTestId('button-client-create').click();
  await page.getByLabel('Nachname').fill('Draft client');
  await page.goBack();

  await page.goto('cars');
  await page.getByTestId('button-car-create').click();
  await expect(page.getByLabel('Kennzeichen')).toBeVisible();
  await expect(banner(page)).not.toBeVisible();
  await page.getByLabel('Kennzeichen').fill('DRAFT 1');
  await page.goBack();

  await page.goto('clients/_new');
  await expect(banner(page)).toContainText('Draft client');
  await continueDraft(page);
  await expect(page.getByLabel('Nachname')).toHaveValue('Draft client');

  // reloading keeps the draft of the car
  await page.goto('cars/_new');
  await expect(banner(page)).toContainText('DRAFT 1');
  await continueDraft(page);
  await expect(page.getByLabel('Kennzeichen')).toHaveValue('DRAFT 1');
});

test('the draft of an order fits on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('orders/_new');
  await page
    .getByLabel('Titel')
    .fill(`Order with a long title ${'x'.repeat(60)}`);
  await page.goto('orders');
  await page.goto('orders/_new');

  await expect(banner(page)).toBeVisible();
  const dialogContent = page.locator('.MuiDialogContent-root');
  expect(
    await dialogContent.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  for (const button of await banner(page).getByRole('button').all()) {
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
});
