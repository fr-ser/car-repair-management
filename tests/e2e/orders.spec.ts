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

test('saving a new order twice does not create a duplicate', async ({
  page,
}) => {
  const title = `Saved twice ${Date.now()}`;
  await fillNewOrder(page, title, '23022026');

  // the dialog switches to the created order, which can become an invoice right away
  await page.getByTestId('button-order-save').click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  await expect(page.getByTestId('button-order-save-as-invoice')).toBeEnabled();
  await expect(page.getByLabel('Titel')).toHaveValue(title);

  await page.getByTestId('button-order-save').click();
  await expect(page.getByText('Auftrag aktualisiert')).toBeVisible();
  await page.keyboard.press('Escape');

  const row = page.getByTestId(/order-row-.*/).filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await deleteRow(row);
});

test('closing an order with unsaved changes asks first', async ({ page }) => {
  await page.goto('orders');
  await page.getByTestId('button-order-create').click();
  const title = page.getByLabel('Titel');
  const discardButton = page.getByTestId('confirm-dialog-button-confirm');

  // nothing entered yet: closes without a question
  await expect(title).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(title).not.toBeVisible();

  await page.getByTestId('button-order-create').click();
  await title.fill('Unsaved order');
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Weiter bearbeiten' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(discardButton).not.toBeVisible();
  await expect(title).toHaveValue('Unsaved order');

  await page.keyboard.press('Escape');
  await discardButton.click();
  await expect(title).not.toBeVisible();
});

test('order dialog buttons fit on a phone', async ({ page }) => {
  const title = `Phone order ${Date.now()}`;
  await fillNewOrder(page, title, '23022026');
  await page.getByTestId('button-order-save').click();
  await page.keyboard.press('Escape');
  const row = page.getByTestId(/order-row-.*/).filter({ hasText: title });

  // phone widths at which the four buttons of an existing order wrap differently
  for (const width of [360, 412]) {
    await page.setViewportSize({ width, height: 800 });
    await row.click();

    const dialog = (await page.locator('.MuiDialog-paper').boundingBox())!;
    const buttons = page.locator('.MuiDialogActions-root button');
    await expect(buttons).toHaveCount(4);
    for (const button of await buttons.all()) {
      // neither out of the dialog nor with a cut-off label
      const box = (await button.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(dialog.x);
      expect(box.x + box.width).toBeLessThanOrEqual(dialog.x + dialog.width);
      expect(
        await button.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
  }

  await page.setViewportSize({ width: 1280, height: 720 });
  await deleteRow(row);
});

test('order item fields are arranged in rows', async ({ page }) => {
  await fillNewOrder(page, `Layout order ${Date.now()}`, '23022026');
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  const item = page.getByTestId('position-item-0');
  // the outlined field, as the input of a multi-line field is only as high as its text
  const fieldBox = async (label: string) =>
    (await item
      .getByLabel(label)
      .locator(
        'xpath=ancestor::div[contains(@class, "MuiFormControl-root")][1]',
      )
      .boundingBox())!;
  const labels = [
    'Artikel',
    'Beschreibung',
    'Preis/Einheit',
    'Menge',
    'Rabatt %',
    'Netto',
  ];
  const fieldBoxes = async () => {
    const [article, description, price, amount, discount, net] =
      await Promise.all(labels.map(fieldBox));
    return { article, description, price, amount, discount, net };
  };

  // on a phone the description gets a full row and the numbers share two rows below it
  await page.setViewportSize({ width: 360, height: 800 });
  const phone = await fieldBoxes();
  expect(phone.description.y).toBeGreaterThan(phone.article.y);
  expect(phone.price.y).toBeGreaterThan(phone.description.y);
  expect(phone.amount.y).toBeCloseTo(phone.price.y, 0);
  expect(phone.discount.y).toBeGreaterThan(phone.price.y);
  expect(phone.net.y).toBeCloseTo(phone.discount.y, 0);
  expect(phone.discount.x).toBeCloseTo(phone.price.x, 0);
  expect(phone.net.x).toBeCloseTo(phone.amount.x, 0);
  expect(phone.description.x).toBeCloseTo(phone.price.x, 0);
  expect(phone.description.x + phone.description.width).toBeCloseTo(
    phone.amount.x + phone.amount.width,
    0,
  );

  // on a desktop all fields share one row
  await page.setViewportSize({ width: 1280, height: 720 });
  const desktop = await fieldBoxes();
  for (const box of Object.values(desktop)) {
    expect(box.y).toBeCloseTo(desktop.article.y, 0);
  }
});
