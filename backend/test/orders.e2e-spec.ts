import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import {
  CreateOrderDto,
  CreateOrderPositionDto,
  OrderStatus,
  PositionType,
} from '@/src/orders/order.dto';
import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp, getValidJwt, resetDatabase } from './helpers';

describe('Orders e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: string;
  let carId: number;
  let clientId: number;

  beforeAll(async () => {
    [, app] = await createTestClientApp();

    prisma = app.get(PrismaService);
    const config = app.get(ConfigService);
    pactum.request.setBaseUrl(`http://localhost:${config.get('PORT')}`);
    jwt = await getValidJwt(app);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const client = await prisma.client.create({
      data: { firstName: 'Alex', lastName: 'Smith' },
    });
    const car = await prisma.car.create({
      data: {
        licensePlate: 'TEST 1',
        manufacturer: 'Example',
        model: 'Model',
        clientId: client.id,
      },
    });
    carId = car.id;
    clientId = client.id;
    await prisma.article.createMany({
      data: [
        { id: 'OIL', description: 'Engine oil', price: '10', amount: '20' },
        { id: 'FILTER/1', description: 'Filter', price: '5', amount: '10' },
        // amount null: the stock of this article is not tracked
        { id: 'BULB', description: 'Bulb', price: '2', amount: null },
      ],
    });
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  function item(
    sortOrder: number,
    articleId: string | undefined,
    amount: string,
  ): CreateOrderPositionDto {
    return {
      type: PositionType.ITEM,
      sortOrder,
      articleId,
      description: articleId ?? 'Labour',
      pricePerUnit: '10',
      amount,
    };
  }

  function orderWith(positions: CreateOrderPositionDto[]): CreateOrderDto {
    return {
      title: 'Inspection',
      orderDate: '2026-03-17',
      carId,
      clientId,
      positions,
    };
  }

  async function createOrder(dto: CreateOrderDto): Promise<number> {
    const response = await pactum
      .spec()
      .post('/api/orders')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody(dto)
      .expectStatus(201)
      .toss();
    return (response.body as { id: number }).id;
  }

  async function stock() {
    const articles = await prisma.article.findMany({ orderBy: { id: 'asc' } });
    return Object.fromEntries(
      articles.map(({ id, amount }) => [id, amount?.toString() ?? null]),
    );
  }

  it('numbers a new order and takes its articles out of stock', async () => {
    const response = await pactum
      .spec()
      .post('/api/orders')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody(
        orderWith([
          { type: PositionType.HEADING, sortOrder: 0, text: 'Parts' },
          item(1, 'OIL', '4.5'),
          item(2, 'FILTER/1', '1'),
          item(3, 'OIL', '0.5'),
          item(4, 'BULB', '2'),
          item(5, undefined, '3'),
        ]),
      )
      .expectStatus(201)
      .toss();

    const order = response.body as {
      id: number;
      orderNumber: string;
      status: string;
      positions: unknown[];
    };
    expect(order.orderNumber).toBe(`Auf${order.id}`);
    expect(order.status).toBe(OrderStatus.IN_PROGRESS);
    expect(order.positions).toHaveLength(6);
    expect(await stock()).toEqual({
      BULB: null,
      'FILTER/1': '9',
      OIL: '15',
    });
  });

  it('books only the difference when the positions change', async () => {
    const id = await createOrder(
      orderWith([item(0, 'OIL', '4'), item(1, 'FILTER/1', '2')]),
    );

    // more oil, the filter replaced by a bulb
    await pactum
      .spec()
      .patch(`/api/orders/${id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody({ positions: [item(0, 'OIL', '5'), item(1, 'BULB', '1')] })
      .expectStatus(200);

    expect(await stock()).toEqual({
      BULB: null,
      'FILTER/1': '10',
      OIL: '15',
    });
  });

  it('keeps positions and stock when an update leaves out the positions', async () => {
    const id = await createOrder(orderWith([item(0, 'OIL', '4')]));

    await pactum
      .spec()
      .patch(`/api/orders/${id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody({ title: 'Renamed', status: OrderStatus.DONE })
      .expectStatus(200)
      .expectJsonLike({
        title: 'Renamed',
        status: OrderStatus.DONE,
        positions: [{ articleId: 'OIL', amount: '4' }],
      });

    expect((await stock()).OIL).toBe('16');
  });

  it('puts the articles back in stock when the order is deleted', async () => {
    const id = await createOrder(
      orderWith([item(0, 'OIL', '4'), item(1, 'FILTER/1', '2')]),
    );

    await pactum
      .spec()
      .delete(`/api/orders/${id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200);

    expect(await stock()).toEqual({
      BULB: null,
      'FILTER/1': '10',
      OIL: '20',
    });
    expect(await prisma.orderPosition.count()).toBe(0);
  });

  it('returns 404 when deleting an unknown order', async () => {
    await pactum
      .spec()
      .delete('/api/orders/999999')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(404);
  });

  it('lists only orders in progress in the pending overview', async () => {
    await createOrder({ ...orderWith([]), title: 'Open job' });
    await createOrder({
      ...orderWith([]),
      title: 'Finished job',
      status: OrderStatus.DONE,
    });
    await createOrder({
      ...orderWith([]),
      title: 'Cancelled job',
      status: OrderStatus.CANCELLED,
    });

    const response = await pactum
      .spec()
      .get('/api/orders/overview/pending')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .toss();

    const body = response.body as {
      data: { title: string; car: { licensePlate: string } }[];
      meta: { totalItems: number };
    };
    expect(body.data.map(({ title }) => title)).toEqual(['Open job']);
    expect(body.data[0].car.licensePlate).toBe('TEST 1');
    expect(body.meta.totalItems).toBe(1);
  });

  it('filters the order list by car', async () => {
    const otherCar = await prisma.car.create({
      data: { licensePlate: 'OTHER 1', manufacturer: 'X', model: 'Y' },
    });
    await createOrder({ ...orderWith([]), title: 'First car job' });
    await createOrder({
      ...orderWith([]),
      title: 'Other car job',
      carId: otherCar.id,
    });

    await pactum
      .spec()
      .get('/api/orders')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withQueryParams({ carId: otherCar.id })
      .expectStatus(200)
      .expectJsonLike({
        data: [{ title: 'Other car job' }],
        meta: { totalItems: 1 },
      });
  });
});
