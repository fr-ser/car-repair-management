import pactum from 'pactum';
import { describe, expect, it } from 'vitest';

import { TableOverview } from '@/src/database-overview/database-overview.service';

import { setupTestApp } from './helpers';

describe('Database overview e2e', () => {
  const app = setupTestApp();

  it('returns the count and the latest change of each major table', async () => {
    await app.prisma.client.create({
      // changed after the newer client
      data: {
        lastName: 'Older',
        createdAt: new Date('2026-01-01T08:00:00Z'),
        updatedAt: new Date('2026-03-01T08:00:00Z'),
      },
    });
    await app.prisma.client.create({
      data: {
        lastName: 'Newer',
        createdAt: new Date('2026-02-01T08:00:00Z'),
        updatedAt: new Date('2026-02-01T08:00:00Z'),
      },
    });

    await app
      .asAdministration()
      .get('/api/database-overview')
      .expectStatus(200)
      .expectJson([
        {
          table: 'Client',
          count: 2,
          lastUpdatedAt: '2026-03-01T08:00:00.000Z',
        },
        { table: 'Car', count: 0, lastUpdatedAt: null },
        { table: 'Article', count: 0, lastUpdatedAt: null },
        { table: 'Order', count: 0, lastUpdatedAt: null },
        { table: 'Document', count: 0, lastUpdatedAt: null },
      ]);
  });

  describe('latest change', () => {
    const longAgo = new Date('2026-01-01T08:00:00Z');

    async function getLastUpdatedAt(table: string): Promise<string> {
      const overview: unknown = await app
        .asAdministration()
        .get('/api/database-overview')
        .returns('res.body');
      const entry = (overview as TableOverview[]).find(
        (entry) => entry.table === table,
      );
      return String(entry?.lastUpdatedAt);
    }

    /** A client with a car and an order, all created and changed long ago */
    async function createOrder() {
      const timestamps = { createdAt: longAgo, updatedAt: longAgo };
      const client = await app.prisma.client.create({
        data: { lastName: 'Owner', ...timestamps },
      });
      const car = await app.prisma.car.create({
        data: {
          licensePlate: 'B-AB 1',
          manufacturer: 'VW',
          model: 'Golf',
          ...timestamps,
        },
      });
      const order = await app.prisma.order.create({
        data: {
          title: 'Inspection',
          orderDate: '2026-01-01',
          status: 'in_progress',
          carId: car.id,
          clientId: client.id,
          ...timestamps,
        },
      });
      return { client, car, order };
    }

    it('counts a new record', async () => {
      await app
        .asUser()
        .post('/api/clients')
        .withJson({ lastName: 'New', email: 'new@example.com' })
        .expectStatus(201);

      expect(await getLastUpdatedAt('Client')).not.toBe('null');
    });

    it('counts an edit of only the positions of an order', async () => {
      const { order } = await createOrder();
      expect(await getLastUpdatedAt('Order')).toBe(longAgo.toISOString());

      await app
        .asUser()
        .patch(`/api/orders/${order.id}`)
        .withJson({
          positions: [{ type: 'heading', sortOrder: 0, text: 'New' }],
        })
        .expectStatus(200);

      expect(await getLastUpdatedAt('Order')).not.toBe(longAgo.toISOString());
    });

    it('counts linking a car to a client', async () => {
      const { client, car } = await createOrder();
      expect(await getLastUpdatedAt('Car')).toBe(longAgo.toISOString());

      await app
        .asUser()
        .patch(`/api/cars/${car.id}`)
        .withJson({ clientId: client.id })
        .expectStatus(200);

      expect(await getLastUpdatedAt('Car')).not.toBe(longAgo.toISOString());
    });
  });

  it('is only available to the administration and diagnostics users', async () => {
    await pactum.spec().get('/api/database-overview').expectStatus(401);
    await app.asUser().get('/api/database-overview').expectStatus(403);
    await app.asDiagnostics().get('/api/database-overview').expectStatus(200);
  });

  describe('last page loads', () => {
    const pageLoad = {
      deviceType: 'desktop',
      os: 'Windows NT 10.0',
      browser: 'Chrome 143.0.0.0',
      screenWidth: 1920,
      screenHeight: 1080,
      windowWidth: 1903,
      windowHeight: 959,
      pixelRatio: 1.25,
      touchPoints: 0,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    };

    it('returns the latest page load and assistant use of each user, the latest page load first', async () => {
      await app.prisma.lastPageLoad.create({
        data: {
          ...pageLoad,
          userName: 'older',
          createdAt: new Date('2026-01-01T08:00:00Z'),
          updatedAt: new Date('2026-02-01T08:00:00Z'),
        },
      });
      await app.prisma.lastPageLoad.create({
        data: {
          ...pageLoad,
          userName: 'newer',
          deviceType: null,
          os: null,
          browser: null,
          userAgent: null,
          createdAt: new Date('2026-01-01T08:00:00Z'),
          updatedAt: new Date('2026-03-01T08:00:00Z'),
        },
      });
      const grant = {
        userName: 'older',
        clientId: 'client',
        credentialsHash: 'credentials',
        expiresAt: new Date('2026-05-01T08:00:00Z'),
      };
      await app.prisma.oAuthGrant.createMany({
        data: [
          {
            ...grant,
            clientName: 'Last used',
            refreshTokenHash: '1',
            lastUsedAt: new Date('2026-04-02T08:00:00Z'),
          },
          {
            ...grant,
            clientName: 'Used before',
            refreshTokenHash: '2',
            lastUsedAt: new Date('2026-04-01T08:00:00Z'),
          },
        ],
      });

      await app
        .asAdministration()
        .get('/api/database-overview/last-page-loads')
        .expectStatus(200)
        .expectHeader('cache-control', 'no-store')
        .expectJson([
          {
            ...pageLoad,
            userName: 'newer',
            deviceType: null,
            os: null,
            browser: null,
            userAgent: null,
            createdAt: '2026-01-01T08:00:00.000Z',
            updatedAt: '2026-03-01T08:00:00.000Z',
            lastAssistantUse: null,
          },
          {
            ...pageLoad,
            userName: 'older',
            createdAt: '2026-01-01T08:00:00.000Z',
            updatedAt: '2026-02-01T08:00:00.000Z',
            lastAssistantUse: {
              clientName: 'Last used',
              lastUsedAt: '2026-04-02T08:00:00.000Z',
            },
          },
        ]);
    });

    it('is only available to the administration and diagnostics users', async () => {
      const url = '/api/database-overview/last-page-loads';
      await pactum.spec().get(url).expectStatus(401);
      await app.asUser().get(url).expectStatus(403);
      await app.asDiagnostics().get(url).expectStatus(200);
    });
  });
});
