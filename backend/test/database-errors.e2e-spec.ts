import { describe, expect, it } from 'vitest';

import { setupTestApp } from './helpers';

const UNKNOWN_ID = 999999;

describe('Database errors e2e', () => {
  const app = setupTestApp();

  async function createOrder() {
    const client = await app.prisma.client.create({
      data: { firstName: 'Test' },
    });
    const car = await app.prisma.car.create({
      data: { licensePlate: 'AB-CD 123', manufacturer: 'BMW', model: 'M3' },
    });
    await app.prisma.order.create({
      data: {
        title: 'Oil change',
        orderDate: '2026-01-10',
        status: 'in_progress',
        clientId: client.id,
        carId: car.id,
      },
    });
    return { client, car };
  }

  it('returns 409 when deleting a client with orders and keeps the client', async () => {
    const { client } = await createOrder();

    await app
      .asUser()
      .delete(`/api/clients/${client.id}`)
      .expectStatus(409)
      .expectJsonLike({ message: 'The record is still used by other records' });

    expect(await app.prisma.client.count()).toBe(1);
  });

  it('returns 409 when deleting a car with orders and keeps the car', async () => {
    const { car } = await createOrder();

    await app
      .asUser()
      .delete(`/api/cars/${car.id}`)
      .expectStatus(409)
      .expectJsonLike({ message: 'The record is still used by other records' });

    expect(await app.prisma.car.count()).toBe(1);
  });

  it('returns 409 for a duplicate article number and keeps the article', async () => {
    const article = { id: 'A/1', description: 'Oil', price: '10' };
    await app.prisma.article.create({ data: article });

    await app
      .asUser()
      .post('/api/articles')
      .withBody({ ...article, description: 'Other oil' })
      .expectStatus(409)
      .expectJsonLike({ message: 'A record with this value already exists' });

    expect(await app.prisma.article.findMany()).toMatchObject([
      { description: 'Oil' },
    ]);
  });

  it('returns 409 when a new car refers to an unknown client', async () => {
    await app
      .asUser()
      .post('/api/cars')
      .withBody({
        licensePlate: 'AB-CD 123',
        manufacturer: 'BMW',
        model: 'M3',
        clientId: UNKNOWN_ID,
      })
      .expectStatus(409)
      .expectJsonLike({
        message: 'The request refers to a record that does not exist',
      });
  });

  it.each([
    `clients/${UNKNOWN_ID}`,
    `cars/${UNKNOWN_ID}`,
    `orders/${UNKNOWN_ID}`,
    `documents/${UNKNOWN_ID}`,
    `documents/${UNKNOWN_ID}/pdf`,
  ])('returns 404 when reading the unknown %s', async (path) => {
    await app.asUser().get(`/api/${path}`).expectStatus(404);
  });

  it.each([
    { path: `clients/${UNKNOWN_ID}`, body: { firstName: 'Test' } },
    { path: `cars/${UNKNOWN_ID}`, body: { color: 'red' } },
    { path: `orders/${UNKNOWN_ID}`, body: { title: 'Test' } },
    { path: 'articles/unknown', body: { description: 'Test' } },
  ])('returns 404 when changing the unknown $path', async ({ path, body }) => {
    await app
      .asUser()
      .patch(`/api/${path}`)
      .withBody(body)
      .expectStatus(404)
      .expectJsonLike({ message: 'Record not found' });
  });

  it.each([
    `clients/${UNKNOWN_ID}`,
    `cars/${UNKNOWN_ID}`,
    `orders/${UNKNOWN_ID}`,
    `documents/${UNKNOWN_ID}`,
    'articles/unknown',
  ])('returns 404 when deleting the unknown %s', async (path) => {
    await app.asUser().delete(`/api/${path}`).expectStatus(404);
  });
});
