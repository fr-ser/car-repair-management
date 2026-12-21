import pactum from 'pactum';
import { describe, it } from 'vitest';

import { setupTestApp } from './helpers';

describe('Database overview e2e', () => {
  const app = setupTestApp();

  it('returns the count and newest creation time of each major table', async () => {
    await app.prisma.client.create({
      data: { lastName: 'Older', createdAt: new Date('2026-01-01T08:00:00Z') },
    });
    await app.prisma.client.create({
      data: { lastName: 'Newer', createdAt: new Date('2026-02-01T08:00:00Z') },
    });

    await app
      .asAdministration()
      .get('/api/database-overview')
      .expectStatus(200)
      .expectJson([
        {
          table: 'Client',
          count: 2,
          lastCreatedAt: '2026-02-01T08:00:00.000Z',
        },
        { table: 'Car', count: 0, lastCreatedAt: null },
        { table: 'Article', count: 0, lastCreatedAt: null },
        { table: 'Order', count: 0, lastCreatedAt: null },
        { table: 'Document', count: 0, lastCreatedAt: null },
      ]);
  });

  it('is only available to the administration and read-only users', async () => {
    await pactum.spec().get('/api/database-overview').expectStatus(401);
    await app.asUser().get('/api/database-overview').expectStatus(403);
    await app.asReadOnly().get('/api/database-overview').expectStatus(200);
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

    it('returns the latest page load of each user, the most recent first', async () => {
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
          },
          {
            ...pageLoad,
            userName: 'older',
            createdAt: '2026-01-01T08:00:00.000Z',
            updatedAt: '2026-02-01T08:00:00.000Z',
          },
        ]);
    });

    it('is only available to the administration and read-only users', async () => {
      const url = '/api/database-overview/last-page-loads';
      await pactum.spec().get(url).expectStatus(401);
      await app.asUser().get(url).expectStatus(403);
      await app.asReadOnly().get(url).expectStatus(200);
    });
  });
});
