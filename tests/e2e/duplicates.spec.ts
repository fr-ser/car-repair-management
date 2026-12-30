import { expect, test } from '@playwright/test';

test('a new car with an existing license plate shows the existing one', async ({
  page,
}) => {
  await page.goto('cars/_new');
  const warning = page.getByTestId('duplicate-warning');

  await page.getByLabel('Kennzeichen').fill('test pw1');
  await expect(warning).toContainText('TEST-PW');
  await expect(warning.getByRole('link')).toHaveAttribute(
    'href',
    /\/cars\/\d+$/,
  );

  await page.getByLabel('Kennzeichen').fill('another plate');
  await expect(warning).toHaveCount(0);
});

test('a new client with an existing name shows the existing one', async ({
  page,
}) => {
  // the warning must also fit on the reference phone
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('clients/_new');

  await page.getByLabel('Vorname').fill('test first 1');
  await page.getByLabel('Nachname').fill('TEST LAST 1');

  const warning = page.getByTestId('duplicate-warning');
  await expect(warning).toContainText('Test First 1');
  await expect(warning).toBeInViewport();
  await expect(page.getByTestId('button-client-save')).toBeInViewport();
});
