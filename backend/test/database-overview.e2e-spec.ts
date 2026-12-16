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
          entity: 'clients',
          count: 2,
          lastCreatedAt: '2026-02-01T08:00:00.000Z',
        },
        { entity: 'cars', count: 0, lastCreatedAt: null },
        { entity: 'orders', count: 0, lastCreatedAt: null },
        { entity: 'documents', count: 0, lastCreatedAt: null },
        { entity: 'articles', count: 0, lastCreatedAt: null },
      ]);
  });

  it('is only available to the administration and read-only users', async () => {
    await pactum.spec().get('/api/database-overview').expectStatus(401);
    await app.asUser().get('/api/database-overview').expectStatus(403);
    await app.asReadOnly().get('/api/database-overview').expectStatus(200);
  });
});
