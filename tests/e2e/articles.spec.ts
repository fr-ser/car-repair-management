import { expect, test } from '@playwright/test';

import { deleteRow } from './helpers';

test('create-edit-delete-article', async ({ page }) => {
  await page.goto('articles');

  // create a new article
  const id = `ART${Date.now()}`;
  const description = `Test Artikel ${Date.now()}`;

  await page.getByTestId('button-article-create').click();

  await page.getByLabel('Artikel-Nr').fill(id);
  await page.getByLabel('Bezeichnung').fill(description);
  await page.getByLabel('Preis / Einheit').fill('12,50');
  await page.getByTestId('button-article-save').click();
  await page.keyboard.press('Escape');

  // check that the new article appears with correct data
  const row = page.getByTestId(`article-row-${id}`);
  await expect(row.getByTestId(`article-id-${id}`)).toHaveText(id);
  await expect(row.getByTestId(`article-description-${id}`)).toHaveText(
    description,
  );

  // edit the article: change description
  await row.click();

  const updatedDescription = `Updated Artikel ${Date.now()}`;
  await page.getByLabel('Bezeichnung').fill(updatedDescription);
  await page.getByTestId('button-article-save').click();
  await page.keyboard.press('Escape');

  await expect(row.getByTestId(`article-description-${id}`)).toHaveText(
    updatedDescription,
  );

  await deleteRow(row);
});
