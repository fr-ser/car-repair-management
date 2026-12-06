import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { rm, writeFile } from 'fs/promises';
import pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp, getValidJwt } from './helpers';

describe('Logs e2e', () => {
  let app: INestApplication;
  let logFilePath: string;
  let jwt: string;

  beforeAll(async () => {
    [, app] = await createTestClientApp();
    const config = app.get(ConfigService);
    logFilePath = config.getOrThrow<string>('LOG_FILE_PATH');
    jwt = await getValidJwt(app);
    pactum.request.setBaseUrl(`http://localhost:${config.get('PORT')}`);
  });

  beforeEach(async () => {
    await writeFile(
      logFilePath,
      [
        '\x1b[32m[Nest] 1  - \x1b[39mLOG [HTTP] GET /api/orders',
        '[Nest] 1  - ERROR [ExceptionsHandler] boom',
        '    at someFunction (file.js:1:1)',
        '[Nest] 1  - LOG [HTTP] GET /api/cars',
        '',
      ].join('\n'),
    );
  });

  afterAll(async () => {
    await rm(logFilePath, { force: true });
    await app.close();
    await app.get(PrismaService).$disconnect();
  });

  it('requires authentication', async () => {
    await pactum.spec().get('/api/logs').expectStatus(401);
  });

  it('returns the whole log as plain text without color codes', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectHeaderContains('content-type', 'text/plain')
      .expectBody(
        [
          '[Nest] 1  - LOG [HTTP] GET /api/orders',
          '[Nest] 1  - ERROR [ExceptionsHandler] boom',
          '    at someFunction (file.js:1:1)',
          '[Nest] 1  - LOG [HTTP] GET /api/cars',
          '',
        ].join('\n'),
      );
  });

  it('filters with grep, exclude, ignoreCase, context and tail', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withQueryParams({ grep: 'error', ignoreCase: 'true', context: 1 })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectBody(
        [
          '[Nest] 1  - LOG [HTTP] GET /api/orders',
          '[Nest] 1  - ERROR [ExceptionsHandler] boom',
          '    at someFunction (file.js:1:1)',
          '',
        ].join('\n'),
      );

    await pactum
      .spec()
      .get('/api/logs')
      .withQueryParams({ exclude: 'HTTP', tail: 1 })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectBody('    at someFunction (file.js:1:1)\n');
  });

  it('treats ignoreCase=false as false', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withQueryParams({ grep: 'error', ignoreCase: 'false' })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectBody('');
  });

  it('offers the logs as a file download', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withQueryParams({ download: 'true' })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectHeaderContains('content-disposition', 'attachment; filename=');
  });

  it('rejects an invalid regular expression', async () => {
    await pactum
      .spec()
      .get('/api/logs')
      .withQueryParams({ grep: '(' })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(400);
  });

  it('returns an empty body when the log file does not exist', async () => {
    await rm(logFilePath, { force: true });
    await pactum
      .spec()
      .get('/api/logs')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectBody('');
  });
});
