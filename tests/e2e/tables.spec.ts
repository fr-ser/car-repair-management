import { Page, expect, test } from '@playwright/test';

const client = {
  id: 1,
  clientNumber: 'K10001',
  firstName: 'Alex',
  lastName: 'Smith',
  company: 'Smith Logistics',
};
const car = {
  id: 1,
  carNumber: 'F2001',
  licensePlate: 'B-XY 123',
  manufacturer: 'Volkswagen',
  model: 'Golf',
  clientId: client.id,
  client,
};
const order = {
  id: 1,
  orderNumber: 'Auf3001',
  title: 'Brake service',
  orderDate: '2026-03-17',
  carId: car.id,
  clientId: client.id,
  car: { carNumber: car.carNumber, licensePlate: car.licensePlate },
  client: {
    clientNumber: client.clientNumber,
    firstName: client.firstName,
    lastName: client.lastName,
    company: client.company,
  },
};

/** The list pages, with the API route of their table and one row in which every column has a value */
const tables = [
  {
    path: 'overview',
    api: '**/api/orders/overview/not-invoiced?*',
    item: order,
    rowTestId: 'not-invoiced-order-row-1',
  },
  {
    path: 'orders',
    api: '**/api/orders?*',
    item: { ...order, positions: [] },
    rowTestId: 'order-row-1',
  },
  {
    path: 'clients',
    api: '**/api/clients?*',
    item: client,
    rowTestId: 'client-row-1',
  },
  { path: 'cars', api: '**/api/cars?*', item: car, rowTestId: 'car-row-1' },
  {
    path: 'articles',
    api: '**/api/articles?*',
    item: {
      id: 'ART-4001',
      description: 'Brake pads',
      price: '49.9',
      amount: '12',
    },
    rowTestId: 'article-row-ART-4001',
  },
  {
    path: 'documents',
    api: '**/api/documents?*',
    item: {
      id: 1,
      documentNumber: 'RE5001',
      type: 'invoice',
      documentDate: '2026-03-18',
      clientCompany: client.company,
      clientFirstName: client.firstName,
      clientLastName: client.lastName,
      carLicensePlate: car.licensePlate,
    },
    rowTestId: 'document-row-1',
  },
];

async function mockList(page: Page, api: string, item: object) {
  await page.route(api, (route) =>
    route.fulfill({
      json: {
        data: [item],
        meta: {
          totalItems: 1,
          page: 1,
          limit: 10,
          totalPages: 1,
          hasNextPage: false,
        },
      },
    }),
  );
}

for (const { path, api, item, rowTestId } of tables) {
  test(`the ${path} table shows all values on smaller screens`, async ({
    page,
  }) => {
    await mockList(page, api, item);
    await page.goto(path);
    const row = page.getByTestId(rowTestId);
    await expect(row).toBeVisible();

    // the first iPhone SE, the reference phone (the later iPhone SE) and a tablet
    for (const width of [320, 375, 700]) {
      await page.setViewportSize({ width, height: 800 });
      const { missing, overflow } = await row.evaluate((element) => {
        // innerText only holds what is rendered, while the text of a hidden column is its textContent
        const shown = (element as HTMLElement).innerText;
        const container = element.closest('.MuiTableContainer-root')!;
        return {
          missing: [...element.querySelectorAll('td')]
            .filter((cell) => getComputedStyle(cell).display === 'none')
            .map((cell) => cell.textContent!.trim())
            .filter((text) => text && !shown.includes(text)),
          overflow: container.scrollWidth - container.clientWidth,
        };
      });
      expect(missing, `width ${width}`).toEqual([]);
      expect(overflow, `width ${width}`).toBe(0);
    }
  });
}

for (const { path, api, item, rowTestId } of tables.filter(({ path }) =>
  ['cars', 'orders', 'overview'].includes(path),
)) {
  test(`the ${path} table shows the name and the company it is searched by`, async ({
    page,
  }) => {
    await mockList(page, api, item);
    await page.goto(path);
    const row = page.getByTestId(rowTestId);
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(
        row
          .getByText('K10001 – Alex Smith (Smith Logistics)')
          .filter({ visible: true }),
      ).toHaveCount(1);
    }
  });
}

test('the order list shows the date as its own column on a phone', async ({
  page,
}) => {
  await mockList(page, '**/api/orders?*', { ...order, positions: [] });
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('orders');
  const dateCell = page
    .getByTestId('order-row-1')
    .getByRole('cell', { name: order.orderDate, exact: true });
  await expect(dateCell).toBeVisible();
});
