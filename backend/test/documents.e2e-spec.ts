import { beforeEach, describe, expect, it } from 'vitest';

import { CreateDocumentDto, DOCUMENT_TYPE } from '@/src/documents/document.dto';

import { setupTestApp } from './helpers';

describe('Documents e2e', () => {
  const app = setupTestApp();
  let orderId: number;
  let carId: number;
  let clientId: number;

  beforeEach(async () => {
    const order = await app.prisma.order.create({
      data: {
        title: 'Inspection',
        orderNumber: 'Auf1',
        orderDate: '2026-03-17',
        status: 'in_progress',
        paymentMethod: 'cash',
        kmStand: 123456,
        client: {
          create: {
            firstName: 'Alex',
            lastName: 'Smith',
            phoneNumber: '0123 456789',
            street: 'Main St. 1',
            postalCode: '12345',
            city: 'Sampletown',
          },
        },
        car: {
          create: {
            licensePlate: 'TEST 1',
            manufacturer: 'Example',
            model: 'Model',
          },
        },
        positions: {
          create: [
            { type: 'heading', sortOrder: 0, text: 'Parts' },
            {
              type: 'item',
              sortOrder: 1,
              description: 'Oil change',
              pricePerUnit: 50,
              amount: 1,
            },
          ],
        },
      },
    });
    orderId = order.id;
    carId = order.carId;
    clientId = order.clientId;
  });

  async function createDocument(dto: CreateDocumentDto) {
    const response = await app
      .asUser()
      .post('/api/documents')
      .withBody(dto)
      .expectStatus(201)
      .toss();
    return response.body as { id: number; documentNumber: string };
  }

  it('keeps an invoice unchanged when its order, car and client change or the order is deleted', async () => {
    const invoice = await createDocument({
      orderId,
      type: DOCUMENT_TYPE.INVOICE,
      documentDate: '2026-03-17',
    });
    expect(invoice.documentNumber).toBe('26-03-001');

    await app
      .asUser()
      .patch(`/api/orders/${orderId}`)
      .withBody({
        positions: [
          {
            type: 'item',
            sortOrder: 0,
            description: 'Brake pads',
            pricePerUnit: '80',
            amount: '2',
          },
        ],
      })
      .expectStatus(200);
    await app
      .asUser()
      .patch(`/api/clients/${clientId}`)
      .withBody({ lastName: 'Jones', city: 'Othertown' })
      .expectStatus(200);
    await app
      .asUser()
      .patch(`/api/cars/${carId}`)
      .withBody({ licensePlate: 'NEW 2' })
      .expectStatus(200);
    await app.asUser().delete(`/api/orders/${orderId}`).expectStatus(200);

    const expectedInvoice = {
      documentNumber: '26-03-001',
      type: DOCUMENT_TYPE.INVOICE,
      orderId,
      paymentMethod: 'cash',
      clientLastName: 'Smith',
      clientCity: 'Sampletown',
      carLicensePlate: 'TEST 1',
      carMileage: '123456',
      positions: [
        { type: 'heading', text: 'Parts' },
        { type: 'item', description: 'Oil change', amount: '1' },
      ],
    };
    const response = await app
      .asUser()
      .get(`/api/documents/${invoice.id}`)
      .expectStatus(200)
      .expectJsonLike(expectedInvoice)
      .toss();
    expect((response.body as { positions: unknown[] }).positions).toHaveLength(
      2,
    );

    await app
      .asUser()
      .get(`/api/documents/by-order/${orderId}`)
      .expectStatus(200)
      .expectJsonLike([{ id: invoice.id }]);
  });

  it('numbers invoices and offers in one sequence per month', async () => {
    const created = [
      await createDocument({
        orderId,
        type: DOCUMENT_TYPE.INVOICE,
        documentDate: '2026-03-17',
      }),
      await createDocument({
        orderId,
        type: DOCUMENT_TYPE.OFFER,
        documentDate: '2026-03-20',
      }),
      await createDocument({
        orderId,
        type: DOCUMENT_TYPE.OFFER,
        documentDate: '2026-04-01',
      }),
    ];

    expect(created.map(({ documentNumber }) => documentNumber)).toEqual([
      '26-03-001',
      '26-03-002-K',
      '26-04-001-K',
    ]);
  });

  it('creates only one invoice for an order until it is deleted', async () => {
    const dto = {
      orderId,
      type: DOCUMENT_TYPE.INVOICE,
      documentDate: '2026-03-17',
    };
    const invoice = await createDocument(dto);

    await app
      .asUser()
      .post('/api/documents')
      .withBody(dto)
      .expectStatus(409)
      .expectJsonLike({
        message:
          'The order already has the invoice 26-03-001, which has to be deleted before a new one is created',
      });
    await createDocument({ ...dto, type: DOCUMENT_TYPE.OFFER });
    await createDocument({ ...dto, type: DOCUMENT_TYPE.OFFER });
    expect(
      await app.prisma.document.count({ where: { type: 'invoice' } }),
    ).toBe(1);

    await app.asUser().delete(`/api/documents/${invoice.id}`).expectStatus(200);
    await createDocument(dto);
  });

  it('creates only one invoice when the requests come at the same time', async () => {
    const statusCodes = await Promise.all(
      [1, 2, 3].map(() =>
        app
          .asUser()
          .post('/api/documents')
          .withBody({ orderId, type: DOCUMENT_TYPE.INVOICE })
          .returns(({ res }) => res.statusCode)
          .toss(),
      ),
    );

    expect(statusCodes.sort()).toEqual([201, 409, 409]);
    expect(await app.prisma.document.count()).toBe(1);
  });

  it('rejects an invoice for an order without line items and saves nothing', async () => {
    await app.prisma.orderPosition.deleteMany({ where: { type: 'item' } });

    await app
      .asUser()
      .post('/api/documents')
      .withBody({ orderId, type: DOCUMENT_TYPE.INVOICE })
      .expectStatus(400);

    expect(await app.prisma.document.count()).toBe(0);
  });

  it('returns 404 for an unknown order', async () => {
    await app
      .asUser()
      .post('/api/documents')
      .withBody({ orderId: 999999, type: DOCUMENT_TYPE.OFFER })
      .expectStatus(404);
  });

  it('serves an invoice as ZUGFeRD PDF and several documents as one PDF', async () => {
    const invoice = await createDocument({
      orderId,
      type: DOCUMENT_TYPE.INVOICE,
      documentDate: '2026-03-17',
    });
    const offer = await createDocument({
      orderId,
      type: DOCUMENT_TYPE.OFFER,
      documentDate: '2026-03-17',
    });

    const single = await app
      .asUser()
      .get(`/api/documents/${invoice.id}/pdf`)
      .expectStatus(200)
      .expectHeader('content-type', 'application/pdf')
      .expectHeader(
        'content-disposition',
        'attachment; filename="26-03-001_ZUGFeRD.pdf"',
      )
      .toss();
    const singlePdf = single.buffer as Buffer;
    expect(singlePdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(singlePdf.includes('factur-x.xml')).toBe(true);

    const bulk = await app
      .asUser()
      .post('/api/documents/bulk-pdf')
      .withBody({ ids: [invoice.id, offer.id] })
      .expectStatus(201)
      .expectHeader('content-type', 'application/pdf')
      .toss();
    expect((bulk.buffer as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
