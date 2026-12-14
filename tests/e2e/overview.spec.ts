import { expect, test } from '@playwright/test';

test('view-pending-orders-overview', async ({ page }) => {
  await page.goto('overview');

  // "Offene Aufträge" tab should be visible
  await expect(
    page.getByRole('tab', { name: 'Offene Aufträge' }),
  ).toBeVisible();

  // The seeded in-progress order must appear in the pending orders table
  await expect(page.getByText('Test Order 2')).toBeVisible();
});
