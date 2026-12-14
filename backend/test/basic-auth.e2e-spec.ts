import pactum from 'pactum';
import { describe, it } from 'vitest';

import { setupTestApp } from './helpers';

function basic(userName: string, password: string) {
  return `Basic ${Buffer.from(`${userName}:${password}`).toString('base64')}`;
}

describe('Read-only user Basic auth e2e', () => {
  const app = setupTestApp({ resetDb: false });
  const readOnly = () =>
    basic(app.env('READONLY_USERNAME'), app.env('READONLY_PASSWORD'));

  it('runs SQL queries with Basic auth', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withHeaders('Authorization', readOnly())
      .withBody({ sql: 'SELECT 1 AS one' })
      .expectStatus(200)
      .expectJsonLike({ rows: [[1]] });
  });

  it('reads the logs with Basic auth', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withHeaders('Authorization', readOnly())
      .expectStatus(200);
  });

  it('rejects a wrong password', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withHeaders(
        'Authorization',
        basic(app.env('READONLY_USERNAME'), 'wrong'),
      )
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(401);
  });

  it('does not accept the admin credentials', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withHeaders(
        'Authorization',
        basic(app.env('USERNAME'), app.env('PASSWORD')),
      )
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(401);
  });

  it('does not open endpoints other than the debug ones', async () => {
    await pactum
      .spec()
      .get('/api/clients')
      .withHeaders('Authorization', readOnly())
      .expectStatus(401);
  });
});
