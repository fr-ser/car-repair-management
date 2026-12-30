import { beforeEach, describe, it } from 'vitest';

import { setupTestApp } from './helpers';

describe('Search e2e', () => {
  const app = setupTestApp();

  beforeEach(async () => {
    const client = await app.prisma.client.create({
      data: {
        firstName: 'Alex',
        lastName: 'Müller',
        company: 'Österreich GmbH',
      },
    });
    const car = await app.prisma.car.create({
      data: {
        licensePlate: 'TÜ-A 1',
        manufacturer: 'VW',
        model: 'Golf',
        clientId: client.id,
      },
    });
    const order = await app.prisma.order.create({
      data: {
        title: 'Ölwechsel',
        orderDate: '2026-12-01',
        status: 'in_progress',
        carId: car.id,
        clientId: client.id,
      },
    });
    await app.prisma.article.create({
      data: { id: 'A1', description: 'Zündkerze', price: 5 },
    });
    await app.prisma.document.create({
      data: {
        type: 'offer',
        documentDate: '2026-12-01',
        orderId: order.id,
        clientFirstName: 'Alex',
        clientLastName: 'Müller',
        carLicensePlate: 'TÜ-A 1',
        carManufacturer: 'VW',
        carModel: 'Golf',
      },
    });
  });

  it.each([
    ['clients', 'MÜLLER', 1],
    ['clients', 'müller', 1],
    ['clients', 'österREICH', 1],
    ['clients', 'Muller', 0],
    ['clients', 'Alex Müller', 1],
    ['clients', ' MÜLLER alex ', 1],
    ['clients', 'Peter Müller', 0],
    ['articles', ' Zündkerze ', 1],
    ['cars', 'tü-a', 1],
    ['cars', 'MÜLLER ÖSTERREICH', 1],
    ['orders', 'ölwechsel', 1],
    ['orders', 'ÖLWECHSEL', 1],
    ['orders', 'tü-a', 1],
    ['orders', 'MÜLLER', 1],
    ['orders', 'müller alex', 1],
    ['orders', 'ÖSTERREICH', 1],
    ['orders', 'müller peter', 0],
    ['orders/overview/not-invoiced', 'MÜLLER', 1],
    ['orders/overview/not-invoiced', 'tü-a', 1],
    ['orders/overview/not-invoiced', 'Muller', 0],
    ['articles', 'ZÜNDKERZE', 1],
    ['documents', 'MÜLLER', 1],
    ['documents', 'alex', 1],
    ['documents', 'müller alex', 1],
    ['documents', 'müller peter', 0],
    ['documents', 'tü-a', 1],
    // license plates with other spaces and hyphens
    ['orders', 'TÜA1', 1],
    ['orders', 'tü a-1', 1],
    ['orders', 'TÜ-A 2', 0],
    ['orders/overview/not-invoiced', 'tüa 1', 1],
    ['orders/overview/not-invoiced', 'TÜ-A 2', 0],
    ['documents', 'TÜ A1', 1],
    ['documents', 'TÜ-A 2', 0],
  ])(
    'finds the names, also with umlauts in another case: %s "%s"',
    async (path, search, totalItems) => {
      await app
        .asUser()
        .get(`/api/${path}`)
        .withQueryParams({ search })
        .expectStatus(200)
        .expectJsonLike({ meta: { totalItems } });
    },
  );

  it('rejects a text that is too long for SQLite', async () => {
    await app
      .asUser()
      .get('/api/clients')
      .withQueryParams({ search: 'x'.repeat(201) })
      .expectStatus(400);
  });
});
