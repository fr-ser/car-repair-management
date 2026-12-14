import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

import { deleteRow, fillNewOrder } from './helpers';

test('create-view-delete-document', async ({ page }) => {
  const uniqueTitle = `DocTest Auftrag ${Date.now()}`;
  await fillNewOrder(page, uniqueTitle, '17032026');
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  await page.getByTestId('position-description-0').fill('Test service');
  await page.getByLabel('Preis/Einheit').fill('50');
  await page.getByLabel('Menge').fill('1');

  await page.getByTestId('button-order-save').click();
  await expect(page.getByText('Auftrag erstellt')).toBeVisible();

  // Close the dialog (save keeps it open by design)
  await page.getByRole('button', { name: 'Schließen' }).click();

  // Open the newly created order
  const orderRow = page
    .getByTestId(/order-row-.*/)
    .filter({ hasText: uniqueTitle });
  await orderRow.click();

  // Save as invoice
  await page.getByTestId('button-order-save-as-invoice').click();

  // Should redirect to /documents/:id
  await expect(page).toHaveURL(/\/documents\/\d+/, { timeout: 15_000 });
  const documentId = new URL(page.url()).pathname.split('/').pop();

  // Document view should show car license plate
  await expect(
    page.getByText('TEST-PW', { exact: false }).first(),
  ).toBeVisible();

  // Download the PDF: this runs against the built backend (dist), so it also
  // catches build assets like the PDF fonts going missing
  const pdfResponsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/api/documents/${documentId}/pdf`,
  );
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('button-document-download-pdf').click();
  expect((await pdfResponsePromise).status()).toBe(200);
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/_ZUGFeRD\.pdf$/);
  const pdf = await readFile(await download.path());
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

  // Navigate to documents list
  await page.goto('documents');

  const docRow = page.getByTestId(`document-row-${documentId}`);
  await expect(docRow).toBeVisible();
  await expect(docRow).toContainText('Rechnung');

  // Delete the document
  await deleteRow(docRow);

  // Cleanup: delete the test order
  await page.goto('orders');
  await deleteRow(orderRow);
});

test('create-offer-document', async ({ page }) => {
  const uniqueTitle = `OfferTest Auftrag ${Date.now()}`;
  await fillNewOrder(page, uniqueTitle, '05052026');

  await page.getByTestId('button-order-save').click();
  await expect(page.getByText('Auftrag erstellt')).toBeVisible();

  await page.getByRole('button', { name: 'Schließen' }).click();

  const orderRow = page
    .getByTestId(/order-row-.*/)
    .filter({ hasText: uniqueTitle });
  await orderRow.click();

  // Save as offer (Kostenvoranschlag) instead of invoice
  await page.getByTestId('button-order-save-as-offer').click();

  // Should redirect to /documents/:id
  await expect(page).toHaveURL(/\/documents\/\d+/, { timeout: 15_000 });
  const documentId = new URL(page.url()).pathname.split('/').pop();

  // Document view should show car license plate
  await expect(
    page.getByText('TEST-PW', { exact: false }).first(),
  ).toBeVisible();

  // Cleanup: navigate to documents list and delete the offer
  await page.goto('documents');

  const docRow = page.getByTestId(`document-row-${documentId}`);
  await expect(docRow).toBeVisible();
  await expect(docRow).toContainText('Kostenvoranschlag');

  await deleteRow(docRow);

  // Cleanup: delete the test order
  await page.goto('orders');
  await deleteRow(orderRow);
});
