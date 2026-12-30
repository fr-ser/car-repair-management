import { Page, expect, test } from '@playwright/test';

/** Answers with 60 documents, so there are several pages without creating them */
async function mockDocuments(page: Page) {
  const document = (id: number) => ({
    id,
    documentNumber: `RE${id}`,
    type: 'invoice',
    documentDate: '2026-03-18',
    clientLastName: 'Smith',
    carLicensePlate: 'B-XY 123',
    orderId: 1,
    positions: [],
  });
  await page.route('**/api/documents?*', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const pageNumber = Number(params.get('page'));
    const limit = Number(params.get('limit'));
    const ids = Array.from({ length: 60 }, (_, index) => index + 1);
    return route.fulfill({
      json: {
        data: ids
          .slice((pageNumber - 1) * limit, pageNumber * limit)
          .map(document),
        meta: { totalItems: 60 },
      },
    });
  });
  await page.route('**/api/documents/30', (route) =>
    route.fulfill({ json: document(30) }),
  );
}

for (const goBack of ['button', 'browser']) {
  test(`the document list keeps its page and search after going back with the ${goBack}`, async ({
    page,
  }) => {
    await mockDocuments(page);
    await page.goto('documents');
    // 25 rows, so invoice 26 is on the second page
    await expect(page.getByTestId('document-row-25')).toBeVisible();
    await expect(page.getByTestId('document-row-26')).toHaveCount(0);

    const search = page.getByPlaceholder('Suche nach Dokumentennummer');
    await search.fill('Smith');
    await expect(page).toHaveURL(/search=Smith/);
    await page.getByRole('button', { name: /nächsten Seite/i }).click();
    await page.getByTestId('document-row-30').click();
    await expect(page).toHaveURL(/documents\/30$/);

    if (goBack === 'button') {
      await page.getByTestId('button-document-back').click();
    } else {
      await page.goBack();
    }

    await expect(page.getByTestId('document-row-30')).toBeVisible();
    await expect(search).toHaveValue('Smith');

    // the menu leads to the full list
    await page.getByRole('button', { name: 'Dokumente' }).click();
    await expect(page.getByTestId('document-row-1')).toBeVisible();
    await expect(search).toHaveValue('');
  });
}

test('the document list drops the selection when another page is shown', async ({
  page,
}) => {
  await mockDocuments(page);
  await page.goto('documents');
  await page.getByTestId('document-row-1').getByRole('checkbox').check();
  const download = page.getByRole('button', { name: 'PDF (1)' });
  await expect(download).toBeVisible();

  await page.getByRole('button', { name: /nächsten Seite/i }).click();

  await expect(page.getByTestId('document-row-26')).toBeVisible();
  await expect(download).toHaveCount(0);
});

test('the client list keeps its search after closing a client', async ({
  page,
}) => {
  await page.goto('clients');
  const search = page.getByPlaceholder('Suche nach Kundennummer');
  await search.fill('Test First 1');
  await expect(page).toHaveURL(/search=/);
  await page
    .getByTestId(/client-row-.*/)
    .first()
    .click();
  await expect(page).toHaveURL(/clients\/\d+\?search=/);

  await page.getByRole('button', { name: 'Schließen' }).click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/clients\?search=/);
  await expect(search).toHaveValue('Test First 1');
});
