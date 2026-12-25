import { Locator, Page, expect } from '@playwright/test';

/** Types into an autocomplete and picks the first option containing the text */
export async function selectOption(input: Locator, text: string) {
  await input.fill(text);
  await input.page().getByRole('option', { name: text }).first().click();
}

/** Deletes a table row with its delete button and confirms the dialog */
export async function deleteRow(row: Locator) {
  await row.hover();
  await row.getByTestId(/^button-.*-delete-/).click();
  await row.page().getByTestId('confirm-dialog-button-confirm').click();
  await expect(row).not.toBeVisible();
}

/**
 * Opens the dialog for a new order and fills in the title, the date (DDMMYYYY) and the seeded car and client.
 * Saving is left to the test.
 */
export async function fillNewOrder(page: Page, title: string, date: string) {
  await page.goto('orders');
  await page.getByTestId('button-order-create').click();

  await page.getByLabel('Titel').fill(title);
  // Click the Day spinbutton explicitly to avoid landing on Month or Year
  await page
    .getByRole('group', { name: /Auftragsdatum/ })
    .getByRole('spinbutton')
    .first()
    .click();
  await page.keyboard.type(date);

  await selectOption(page.getByTestId('order-autocomplete-car'), 'TEST-PW');
  await selectOption(
    page.getByTestId('order-autocomplete-client'),
    'Test First 1',
  );
}

/** Checks that the buttons in the card headers of the open dialog stay inside their card, with an uncut label */
export async function expectCardHeaderButtonsFit(page: Page) {
  const buttons = page.locator(
    '.MuiDialog-paper .MuiCardHeader-action .MuiButton-root',
  );
  await expect(buttons.first()).toBeVisible();
  for (const button of await buttons.all()) {
    const fits = await button.evaluate((element) => {
      const card = element.closest('.MuiCard-root')!.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return (
        box.left >= card.left &&
        box.right <= card.right &&
        element.scrollWidth <= element.clientWidth
      );
    });
    expect(fits, await button.innerText()).toBe(true);
  }
}
