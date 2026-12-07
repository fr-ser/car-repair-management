import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { READ_ONLY_ROLE } from '@/src/auth/auth.dto';
import { AuthService } from '@/src/auth/auth.service';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';
import { MAX_SQL_ROWS } from '@/src/sql-query/sql-query.service';

import { createTestClientApp, getValidJwt, resetDatabase } from './helpers';

describe('SQL query e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwt: string;

  const query = (sql: string) =>
    pactum
      .spec()
      .post('/api/sql')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .withBody({ sql });

  beforeAll(async () => {
    [, app] = await createTestClientApp();
    prisma = app.get(PrismaService);
    jwt = await getValidJwt(app);
    pactum.request.setBaseUrl(
      `http://localhost:${app.get(ConfigService).get('PORT')}`,
    );
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('requires authentication', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(401);
  });

  it('is available to the read-only user', async () => {
    const config = app.get(ConfigService);
    const readOnlyJwt = await app
      .get(AuthService)
      .getSignedToken(config.getOrThrow('READONLY_USERNAME'), READ_ONLY_ROLE);

    await pactum
      .spec()
      .post('/api/sql')
      .withCookies(AUTH_JWT_COOKIE_KEY, readOnlyJwt)
      .withBody({ sql: 'SELECT 1 AS one' })
      .expectStatus(200)
      .expectJsonLike({ rows: [[1]] });
  });

  it('returns the columns and rows of a query', async () => {
    await prisma.client.create({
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
    await prisma.client.create({ data: { lastName: 'Unchanged' } });

    await query(sql).expectStatus(400);

    const clients = await prisma.client.findMany();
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
