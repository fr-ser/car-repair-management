import { beforeEach, describe, expect, it } from 'vitest';

import {
  CreateOrderDto,
  CreateOrderPositionDto,
  OrderStatus,
  PositionType,
} from '@/src/orders/order.dto';

import { setupTestApp } from './helpers';

describe('Orders e2e', () => {
  const app = setupTestApp();
  let carId: number;
  let clientId: number;

  beforeEach(async () => {
    const client = await app.prisma.client.create({
      data: { firstName: 'Alex', lastName: 'Smith' },
    });
    const car = await app.prisma.car.create({
      data: {
        licensePlate: 'TEST 1',
        manufacturer: 'Example',
        model: 'Model',
        clientId: client.id,
      },
    });
    carId = car.id;
    clientId = client.id;
    await app.prisma.article.createMany({
      data: [
        { id: 'OIL', description: 'Engine oil', price: '10', amount: '20' },
        { id: 'FILTER/1', description: 'Filter', price: '5', amount: '10' },
        // amount null: the stock of this article is not tracked
        { id: 'BULB', description: 'Bulb', price: '2', amount: null },
      ],
    });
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
    const response = await app
      .asUser()
      .post('/api/orders')
      .withBody(dto)
      .expectStatus(201)
      .toss();
    return (response.body as { id: number }).id;
  }

  async function stock() {
    const articles = await app.prisma.article.findMany({
      orderBy: { id: 'asc' },
    });
    return Object.fromEntries(
      articles.map(({ id, amount }) => [id, amount?.toString() ?? null]),
    );
  }

  it('numbers a new order and takes its articles out of stock', async () => {
    const response = await app
      .asUser()
      .post('/api/orders')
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
    await app
      .asUser()
      .patch(`/api/orders/${id}`)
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

    await app
      .asUser()
      .patch(`/api/orders/${id}`)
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

    await app.asUser().delete(`/api/orders/${id}`).expectStatus(200);

    expect(await stock()).toEqual({
      BULB: null,
      'FILTER/1': '10',
      OIL: '20',
    });
    expect(await app.prisma.orderPosition.count()).toBe(0);
  });

  it('returns 404 when deleting an unknown order', async () => {
    await app.asUser().delete('/api/orders/999999').expectStatus(404);
  });

  describe('not invoiced overview', () => {
    async function createDocument(orderId: number, type: string) {
      await app
        .asUser()
        .post('/api/documents')
        .withBody({ orderId, type })
        .expectStatus(201);
    }

    async function fetchNotInvoiced(
      query: Record<string, string> = { page: '1' },
    ) {
      const response = await app
        .asUser()
        .get('/api/orders/overview/not-invoiced')
        .withQueryParams(query)
        .expectStatus(200)
        .toss();
      return response.body as {
        data: {
          title: string;
          car: { licensePlate: string };
          client: { lastName: string };
        }[];
        meta: { totalItems: number };
      };
    }

    function order(title: string, orderDate = '2026-03-17') {
      // documents need at least one item
      return { ...orderWith([item(0, undefined, '1')]), title, orderDate };
    }

    it('lists the orders without an invoice that are not cancelled', async () => {
      await createOrder(order('Without document'));
      const withOffer = await createOrder(order('With offer'));
      await createDocument(withOffer, 'offer');
      const invoiced = await createOrder(order('Invoiced'));
      await createDocument(invoiced, 'invoice');
      await createOrder({ ...order('Done'), status: OrderStatus.DONE });
      await createOrder({
        ...order('Cancelled'),
        status: OrderStatus.CANCELLED,
      });

      const body = await fetchNotInvoiced();

      expect(body.data.map(({ title }) => title).sort()).toEqual([
        'Done',
        'With offer',
        'Without document',
      ]);
      expect(body.data[0].car.licensePlate).toBe('TEST 1');
      expect(body.data[0].client.lastName).toBe('Smith');
      expect(body.meta.totalItems).toBe(3);

      const withoutOffer = await fetchNotInvoiced({ withoutOffer: 'true' });
      expect(withoutOffer.data.map(({ title }) => title).sort()).toEqual([
        'Done',
        'Without document',
      ]);
      expect(withoutOffer.meta.totalItems).toBe(2);
      expect(
        (await fetchNotInvoiced({ withoutOffer: 'false' })).meta.totalItems,
      ).toBe(3);
    });

    it('sorts by order date, newest first, and paginates', async () => {
      await createOrder(order('Middle', '2026-02-01'));
      await createOrder(order('Oldest', '2026-01-01'));
      await createOrder(order('Newest', '2026-03-01'));

      const firstPage = await fetchNotInvoiced({ limit: '2' });
      const secondPage = await fetchNotInvoiced({ limit: '2', page: '2' });

      expect(firstPage.data.map(({ title }) => title)).toEqual([
        'Newest',
        'Middle',
      ]);
      expect(firstPage.meta.totalItems).toBe(3);
      expect(secondPage.data.map(({ title }) => title)).toEqual(['Oldest']);
    });

    it('searches in order, car and client', async () => {
      await createOrder(order('Brake job'));
      await createOrder(order('100% check'));

      expect(
        (await fetchNotInvoiced({ search: 'brake' })).data.map(
          ({ title }) => title,
        ),
      ).toEqual(['Brake job']);
      expect((await fetchNotInvoiced({ search: 'smi' })).meta.totalItems).toBe(
        2,
      );
      expect(
        (await fetchNotInvoiced({ search: 'test 1' })).meta.totalItems,
      ).toBe(2);
      // % and _ are matched literally, not as wildcards
      expect(
        (await fetchNotInvoiced({ search: '0%' })).data.map(
          ({ title }) => title,
        ),
      ).toEqual(['100% check']);
      expect((await fetchNotInvoiced({ search: '_' })).meta.totalItems).toBe(0);
    });
  });

  it('lists orders with the company of the client', async () => {
    const company = await app.prisma.client.create({
      data: { company: 'Sample Company' },
    });
    await createOrder({ ...orderWith([]), clientId: company.id });

    await app
      .asUser()
      .get('/api/orders')
      .expectStatus(200)
      .expectJsonLike({ data: [{ client: { company: 'Sample Company' } }] });
  });

  it('filters the order list by car', async () => {
    const otherCar = await app.prisma.car.create({
      data: { licensePlate: 'OTHER 1', manufacturer: 'X', model: 'Y' },
    });
    await createOrder({ ...orderWith([]), title: 'First car job' });
    await createOrder({
      ...orderWith([]),
      title: 'Other car job',
      carId: otherCar.id,
    });

    await app
      .asUser()
      .get('/api/orders')
      .withQueryParams({ carId: otherCar.id })
      .expectStatus(200)
      .expectJsonLike({
        data: [{ title: 'Other car job' }],
        meta: { totalItems: 1 },
      });
  });
});
