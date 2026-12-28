import { Locator, expect, test } from '@playwright/test';

/** Confirms the deletion of a row that the backend refuses to delete */
async function tryToDelete(row: Locator) {
  await row.hover();
  await row.getByTestId(/^button-.*-delete-/).click();
  await row.page().getByTestId('confirm-dialog-button-confirm').click();
}

test('a client with orders cannot be deleted and the user is told why', async ({
  page,
}) => {
  await page.goto('clients');
  const row = page
    .getByTestId(/client-row-.*/)
    .filter({ hasText: 'Test First 1' });

  await tryToDelete(row);

  await expect(page.getByRole('alert')).toHaveText(
    'Der Kunde kann nicht gelöscht werden, weil es noch Aufträge für ihn gibt.',
  );
  await expect(row).toBeVisible();
});

test('a car with orders cannot be deleted and the user is told why', async ({
  page,
}) => {
  await page.goto('cars');
  const row = page.getByTestId(/car-row-.*/).filter({ hasText: 'TEST-PW 1' });

  await tryToDelete(row);

  await expect(page.getByRole('alert')).toHaveText(
    'Das Auto kann nicht gelöscht werden, weil es noch Aufträge dazu gibt.',
  );
  await expect(row).toBeVisible();
});

test('a duplicate article number is rejected and the user is told why', async ({
  page,
}) => {
  await page.goto('articles');
  await page.getByTestId('button-article-create').click();
  await page.getByLabel('Artikel-Nr').fill('ART-PW1');
  await page.getByLabel('Bezeichnung').fill('Duplicate Article');
  await page.getByLabel('Preis / Einheit').fill('10');
  await page.getByTestId('button-article-save').click();

  // not by role: the open dialog hides everything outside of it from assistive technologies
  await expect(
    page.getByText('Diese Artikel-Nr ist bereits vergeben.'),
  ).toBeVisible();
});
