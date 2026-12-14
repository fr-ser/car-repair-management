import { expect, test } from '@playwright/test';

import { deleteRow, fillNewOrder, selectOption } from './helpers';

test('create-edit-delete-order', async ({ page }) => {
  await page.goto('articles');
  const initialArticleAmount = Number(
    await page.getByTestId('article-amount-ART-PW1').textContent(),
  );

  // CREATE
  const title = `Auftrag ${Date.now()}`;
  await fillNewOrder(page, title, '23022026');
  await page.getByTestId('button-order-save').click();
  await page.keyboard.press('Escape');

  const row = page.getByTestId(/order-row-.*/).filter({ hasText: title });
  await expect(row).toHaveCount(1);

  // EDIT — open the newly created order
  await row.click();
  const updatedTitle = `Updated Auftrag ${Date.now()}`;
  await page.getByLabel('Titel').fill(updatedTitle);

  // add a heading
  await page.getByRole('button', { name: 'Überschrift hinzufügen' }).click();
  await page.getByTestId('position-text-0').fill('Arbeiten');

  // add an item based on an existing article
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  await selectOption(page.getByTestId('position-article-1'), 'ART-PW1');
  await page.getByLabel('Menge').nth(0).fill('2');

  // add a free item (no article)
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  await page.getByTestId('position-description-2').fill('Manuelle Position');
  await page.getByLabel('Preis/Einheit').nth(1).fill('50');
  await page.getByLabel('Menge').nth(1).fill('1');

  await page.getByTestId('button-order-save').click();
  await page.keyboard.press('Escape');
  const updatedRow = page
    .getByTestId(/order-row-.*/)
    .filter({ hasText: updatedTitle });
  await expect(updatedRow).toHaveCount(1);

  // check that the article inventory was reduced by the ordered amount
  await page.goto('articles');
  await expect(page.getByTestId('article-amount-ART-PW1')).toHaveText(
    String(initialArticleAmount - 2),
  );

  // DELETE
  await page.goto('orders');
  await deleteRow(updatedRow);
});
