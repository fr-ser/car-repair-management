import pactum from 'pactum';
import { describe, expect, it } from 'vitest';

import { MAX_SQL_ROWS } from '@/src/sql-query/sql-query.service';

import { setupTestApp } from './helpers';

describe('SQL query e2e', () => {
  const app = setupTestApp();

  const query = (sql: string) =>
    app.asAdministration().post('/api/sql').withBody({ sql });

  it('requires authentication', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(401);
  });

  it('is not available to the workshop user', async () => {
    await app
      .asUser()
      .post('/api/sql')
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(403);
  });

  it('is available to the diagnostics user', async () => {
    await app
      .asDiagnostics()
      .post('/api/sql')
      .withBody({ sql: 'SELECT 1 AS one' })
      .expectStatus(200)
      .expectJsonLike({ rows: [[1]] });
  });

  it('returns the columns and rows of a query', async () => {
    await app.prisma.client.create({
      data: { firstName: 'Ada', lastName: 'Lovelace' },
    });

    await query(
      "SELECT firstName AS first, lastName AS last, 1 AS one FROM Client WHERE lastName = 'Lovelace'",
    )
      .expectStatus(200)
      .expectJson({
        columns: ['first', 'last', 'one'],
        rows: [['Ada', 'Lovelace', 1]],
        truncated: false,
      });
  });

  it('describes blobs by their size', async () => {
    await query("SELECT x'0102' AS data")
      .expectStatus(200)
      .expectJson({
        columns: ['data'],
        rows: [['<blob: 2 bytes>']],
        truncated: false,
      });
  });

  it(`returns at most ${MAX_SQL_ROWS} rows`, async () => {
    const response = await query(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${MAX_SQL_ROWS + 5}) SELECT i FROM n`,
    )
      .expectStatus(200)
      .returns('res.body');

    expect(response.rows).toHaveLength(MAX_SQL_ROWS);
    expect(response.truncated).toBe(true);
  });

  it.each([
    ["UPDATE Client SET lastName = 'changed'"],
    ['DELETE FROM Client'],
    ['CREATE TABLE hacked (id INTEGER)'],
    ['DELETE FROM Client RETURNING id'],
  ])('does not change the database: %s', async (sql) => {
    await app.prisma.client.create({ data: { lastName: 'Unchanged' } });

    await query(sql).expectStatus(400);

    const clients = await app.prisma.client.findMany();
    expect(clients.map((client) => client.lastName)).toEqual(['Unchanged']);
  });

  it('rejects invalid SQL', async () => {
    await query('SELEKT 1')
      .expectStatus(400)
      .expectJsonLike({ message: /syntax error/ });
  });

  it('rejects more than one statement', async () => {
    await query('SELECT 1; SELECT 2').expectStatus(400);
  });

  it('rejects an empty statement', async () => {
    await query('').expectStatus(400);
  });
});
