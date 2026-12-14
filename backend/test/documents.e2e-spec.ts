import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { CreateDocumentDto, DOCUMENT_TYPE } from '@/src/documents/document.dto';
import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp, getValidJwt, resetDatabase } from './helpers';

describe('Documents e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: string;
  let orderId: number;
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
    const order = await prisma.order.create({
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

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function createDocument(dto: CreateDocumentDto) {
    const response = await pactum
      .spec()
      .post('/api/documents')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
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

    await pactum
      .spec()
      .patch(`/api/orders/${orderId}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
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
    await pactum
      .spec()
      .patch(`/api/clients/${clientId}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody({ lastName: 'Jones', city: 'Othertown' })
      .expectStatus(200);
    await pactum
      .spec()
      .patch(`/api/cars/${carId}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody({ licensePlate: 'NEW 2' })
      .expectStatus(200);
    await pactum
      .spec()
      .delete(`/api/orders/${orderId}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200);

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
    const response = await pactum
      .spec()
      .get(`/api/documents/${invoice.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectJsonLike(expectedInvoice)
      .toss();
    expect((response.body as { positions: unknown[] }).positions).toHaveLength(
      2,
    );

    await pactum
      .spec()
      .get(`/api/documents/by-order/${orderId}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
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
        type: DOCUMENT_TYPE.INVOICE,
        documentDate: '2026-04-01',
      }),
    ];

    expect(created.map(({ documentNumber }) => documentNumber)).toEqual([
      '26-03-001',
      '26-03-002-K',
      '26-04-001',
    ]);
  });

  it('rejects an invoice for an order without line items and saves nothing', async () => {
    await prisma.orderPosition.deleteMany({ where: { type: 'item' } });

    await pactum
      .spec()
      .post('/api/documents')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody({ orderId, type: DOCUMENT_TYPE.INVOICE })
      .expectStatus(400);

    expect(await prisma.document.count()).toBe(0);
  });

  it('returns 404 for an unknown order', async () => {
    await pactum
      .spec()
      .post('/api/documents')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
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

    const single = await pactum
      .spec()
      .get(`/api/documents/${invoice.id}/pdf`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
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

    const bulk = await pactum
      .spec()
      .post('/api/documents/bulk-pdf')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody({ ids: [invoice.id, offer.id] })
      .expectStatus(201)
      .expectHeader('content-type', 'application/pdf')
      .toss();
    expect((bulk.buffer as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
