import { expect, test } from '@playwright/test';

import { deleteRow, fillNewOrder } from './helpers';

test('not-invoiced-orders-overview', async ({ page }) => {
  const uniqueTitle = `Overview Auftrag ${Date.now()}`;
  await fillNewOrder(page, uniqueTitle, '17032026');
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  await page.getByTestId('position-description-0').fill('Test service');
  await page.getByLabel('Preis/Einheit').fill('50');
  await page.getByLabel('Menge').fill('1');
  await page.getByTestId('button-order-save').click();
  await expect(page.getByText('Auftrag erstellt')).toBeVisible();

  // The new order has no invoice yet
  await page.goto('overview');
  await expect(
    page.getByRole('tab', { name: 'Nicht abgerechnete Aufträge' }),
  ).toBeVisible();
  await page.getByPlaceholder(/^Suche nach Kunde/).fill(uniqueTitle);
  await expect(page.getByText(uniqueTitle)).toBeVisible();

  // Once invoiced, it leaves the overview
  await page.goto('orders');
  const orderRow = page
    .getByTestId(/order-row-.*/)
    .filter({ hasText: uniqueTitle });
  await orderRow.click();
  await page.getByTestId('button-order-save-as-invoice').click();
  await expect(page).toHaveURL(/\/documents\/\d+/, { timeout: 15_000 });
  const documentId = new URL(page.url()).pathname.split('/').pop();

  await page.goto('overview');
  // Wait for the search result, so the check cannot pass while it loads
  const searchResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/api/orders/overview/not-invoiced') &&
      new URL(response.url()).searchParams.get('search') === uniqueTitle,
  );
  await page.getByPlaceholder(/^Suche nach Kunde/).fill(uniqueTitle);
  await searchResponse;
  await expect(page.getByText(uniqueTitle)).toBeHidden();

  // Cleanup: delete the invoice and the order
  await page.goto('documents');
  await deleteRow(page.getByTestId(`document-row-${documentId}`));
  await page.goto('orders');
  await deleteRow(orderRow);
});

test('cancel-and-delete-from-not-invoiced-orders-overview', async ({
  page,
}) => {
  const titles = [
    `Overview cancel ${Date.now()}`,
    `Overview delete ${Date.now()}`,
  ];
  for (const title of titles) {
    await fillNewOrder(page, title, '17032026');
    await page.getByTestId('button-order-save').click();
    await expect(page.getByText('Auftrag erstellt')).toBeVisible();
  }

  await page.goto('overview');
  const search = page.getByPlaceholder(/^Suche nach Kunde/);
  const row = (title: string) =>
    page.getByTestId(/^not-invoiced-order-row-/).filter({ hasText: title });

  // Cancelled orders leave the overview, but stay in the order list
  await search.fill(titles[0]);
  await row(titles[0])
    .getByTestId(/^button-order-cancel-/)
    .click();
  await page.getByTestId('confirm-dialog-button-confirm').click();
  await expect(
    page.getByText('Auftrag wurde als abgebrochen markiert'),
  ).toBeVisible();
  await expect(row(titles[0])).toBeHidden();

  await search.fill(titles[1]);
  await row(titles[1])
    .getByTestId(/^button-order-delete-/)
    .click();
  await page.getByTestId('confirm-dialog-button-confirm').click();
  await expect(page.getByText('Auftrag wurde gelöscht')).toBeVisible();
  await expect(row(titles[1])).toBeHidden();

  await page.goto('orders');
  const orderRow = page
    .getByTestId(/order-row-.*/)
    .filter({ hasText: titles[0] });
  await expect(orderRow).toBeVisible();
  await expect(
    page.getByTestId(/order-row-.*/).filter({ hasText: titles[1] }),
  ).toBeHidden();

  // Cleanup
  await deleteRow(orderRow);
});
