import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pactum from 'pactum';
import { afterAll, beforeAll, describe, it } from 'vitest';

import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp } from './helpers';

describe('Read-only API token e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;

  beforeAll(async () => {
    [, app] = await createTestClientApp();
    prisma = app.get(PrismaService);
    const config = app.get(ConfigService);
    token = config.getOrThrow<string>('READONLY_API_TOKEN');
    pactum.request.setBaseUrl(`http://localhost:${config.get('PORT')}`);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('runs SQL queries with the token', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withHeaders('Authorization', `Bearer ${token}`)
      .withBody({ sql: 'SELECT 1 AS one' })
      .expectStatus(200)
      .expectJsonLike({ rows: [[1]] });
  });

  it('reads the logs with the token', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withHeaders('Authorization', `Bearer ${token}`)
      .expectStatus(200);
  });

  it('rejects a wrong token', async () => {
    await pactum
      .spec()
      .post('/api/sql')
      .withHeaders('Authorization', `Bearer ${token}-wrong`)
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(401);
  });

  it('does not open endpoints other than the debug ones', async () => {
    await pactum
      .spec()
      .get('/api/clients')
      .withHeaders('Authorization', `Bearer ${token}`)
      .expectStatus(401);
  });
});
