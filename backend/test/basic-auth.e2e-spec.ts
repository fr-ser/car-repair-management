import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pactum from 'pactum';
import { afterAll, beforeAll, describe, it } from 'vitest';

import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp } from './helpers';

describe('Read-only user Basic auth e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let config: ConfigService;
  let basic: (userName: string, password: string) => string;
  let readOnly: string;

  beforeAll(async () => {
    [, app] = await createTestClientApp();
    prisma = app.get(PrismaService);
    config = app.get(ConfigService);
    basic = (userName, password) =>
      `Basic ${Buffer.from(`${userName}:${password}`).toString('base64')}`;
    readOnly = basic(
      config.getOrThrow<string>('READONLY_USERNAME'),
      config.getOrThrow<string>('READONLY_PASSWORD'),
    );
    pactum.request.setBaseUrl(`http://localhost:${config.get('PORT')}`);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('runs SQL queries with Basic auth', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withHeaders('Authorization', readOnly)
      .withBody({ sql: 'SELECT 1 AS one' })
      .expectStatus(200)
      .expectJsonLike({ rows: [[1]] });
  });

  it('reads the logs with Basic auth', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withHeaders('Authorization', readOnly)
      .expectStatus(200);
  });

  it('rejects a wrong password', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withHeaders(
        'Authorization',
        basic(config.getOrThrow('READONLY_USERNAME'), 'wrong'),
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
        basic(config.getOrThrow('USERNAME'), config.getOrThrow('PASSWORD')),
      )
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(401);
  });

  it('does not open endpoints other than the debug ones', async () => {
    await pactum
      .spec()
      .get('/api/clients')
      .withHeaders('Authorization', readOnly)
      .expectStatus(401);
  });
});
