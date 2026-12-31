import { rm, writeFile } from 'fs/promises';
import pactum from 'pactum';
import { afterAll, beforeEach, describe, it } from 'vitest';

import { setupTestApp } from './helpers';

describe('Logs e2e', () => {
  const app = setupTestApp({ resetDb: false });
  const logFilePath = () => app.env('LOG_FILE_PATH');

  beforeEach(async () => {
    await rm(`${logFilePath()}.1`, { force: true });
    await rm(`${logFilePath()}.errors`, { force: true });
    await writeFile(
      logFilePath(),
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
    await rm(logFilePath(), { force: true });
    await rm(`${logFilePath()}.1`, { force: true });
    await rm(`${logFilePath()}.errors`, { force: true });
  });

  it('requires authentication', async () => {
    await pactum.spec().get('/api/logs').expectStatus(401);
  });

  it('is only available to the administration and diagnostics users', async () => {
    await app.asUser().get('/api/logs').expectStatus(403);
    await app.asDiagnostics().get('/api/logs').expectStatus(200);
  });

  it('returns the whole log as plain text without color codes', async () => {
    await app
      .asAdministration()
      .get('/api/logs')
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

  it('returns the rotated log before the current one', async () => {
    await writeFile(
      `${logFilePath()}.1`,
      '[Nest] 1  - LOG [HTTP] GET /api/clients\n',
    );

    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ grep: 'HTTP' })
      .expectStatus(200)
      .expectBody(
        [
          '[Nest] 1  - LOG [HTTP] GET /api/clients',
          '[Nest] 1  - LOG [HTTP] GET /api/orders',
          '[Nest] 1  - LOG [HTTP] GET /api/cars',
          '',
        ].join('\n'),
      );
  });

  it('returns the errors kept from older logs first', async () => {
    await writeFile(
      `${logFilePath()}.errors`,
      '[Nest] 1  - ERROR [Test] oldest\n',
    );
    await writeFile(`${logFilePath()}.1`, '[Nest] 1  - ERROR [Test] older\n');

    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ level: 'error' })
      .expectStatus(200)
      .expectBody(
        [
          '[Nest] 1  - ERROR [Test] oldest',
          '[Nest] 1  - ERROR [Test] older',
          '[Nest] 1  - ERROR [ExceptionsHandler] boom',
          '',
        ].join('\n'),
      );
  });

  it('filters with grep, exclude, ignoreCase, context and tail', async () => {
    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ grep: 'error', ignoreCase: 'true', context: 1 })
      .expectStatus(200)
      .expectBody(
        [
          '[Nest] 1  - LOG [HTTP] GET /api/orders',
          '[Nest] 1  - ERROR [ExceptionsHandler] boom',
          '    at someFunction (file.js:1:1)',
          '',
        ].join('\n'),
      );

    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ exclude: 'HTTP', tail: 1 })
      .expectStatus(200)
      .expectBody('    at someFunction (file.js:1:1)\n');
  });

  it('filters by level', async () => {
    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ level: 'error' })
      .expectStatus(200)
      .expectBody('[Nest] 1  - ERROR [ExceptionsHandler] boom\n');
  });

  it('rejects an unknown level', async () => {
    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ level: 'severe' })
      .expectStatus(400);
  });

  it('treats ignoreCase=false as false', async () => {
    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ grep: 'error', ignoreCase: 'false' })
      .expectStatus(200)
      .expectBody('');
  });

  it('offers the logs as a file download', async () => {
    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ download: 'true' })
      .expectStatus(200)
      .expectHeaderContains('content-disposition', 'attachment; filename=');
  });

  it('rejects an invalid regular expression', async () => {
    await app
      .asAdministration()
      .get('/api/logs')
      .withQueryParams({ grep: '(' })
      .expectStatus(400);
  });

  it('returns an empty body when the log file does not exist', async () => {
    await rm(logFilePath(), { force: true });
    await app
      .asAdministration()
      .get('/api/logs')
      .expectStatus(200)
      .expectBody('');
  });
});
