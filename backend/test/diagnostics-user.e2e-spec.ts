import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { describe, expect, it } from 'vitest';

import { DIAGNOSTICS_ROLE } from '@/src/auth/auth.dto';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';

import { setupTestApp } from './helpers';

describe('Diagnostics user e2e', () => {
  const app = setupTestApp();

  it('signs in with the diagnostics credentials', async () => {
    const response = (await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody({
        userName: app.env('DIAGNOSTICS_USERNAME'),
        password: app.env('DIAGNOSTICS_PASSWORD'),
      })
      .expectStatus(201)) as IncomingMessage;

    expect(response.headers['set-cookie']![0]).toContain(
      `${AUTH_JWT_COOKIE_KEY}=`,
    );
  });

  it('does not accept the admin password for the diagnostics user', async () => {
    await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody({
        userName: app.env('DIAGNOSTICS_USERNAME'),
        password: app.env('PASSWORD'),
      })
      .expectStatus(401);
  });

  it('uses the debug endpoints', async () => {
    for (const path of [
      '/api/auth/me',
      '/api/app-info',
      '/api/logs',
      '/api/database-overview',
      '/api/database-overview/last-page-loads',
      '/api/fail2ban/status',
    ]) {
      await app.asDiagnostics().get(path).expectStatus(200);
    }
    await app
      .asDiagnostics()
      .post('/api/sql')
      .withBody({ sql: 'SELECT 1' })
      .expectStatus(200);
  });

  it('may not read the data that AI assistants get over MCP', async () => {
    const { id } = await app.prisma.client.create({
      data: { lastName: 'Meyer' },
    });

    for (const path of [
      '/api/clients',
      `/api/clients/${id}`,
      '/api/clients/duplicates',
      '/api/cars',
      '/api/cars/1',
      '/api/cars/duplicates',
      '/api/orders',
      '/api/orders/1',
      '/api/orders/overview/not-invoiced',
      '/api/articles',
      '/api/documents',
      '/api/documents/1',
      '/api/documents/by-order/1',
    ]) {
      await app.asDiagnostics().get(path).expectStatus(403);
      await app.asDiagnostics().head(path).expectStatus(403);
    }
  });

  it('may not create, change or delete data', async () => {
    const client = await app.prisma.client.create({
      data: { lastName: 'Reader' },
    });

    await app
      .asDiagnostics()
      .post('/api/clients')
      .withBody({ lastName: 'New' })
      .expectStatus(403);
    await app
      .asDiagnostics()
      .patch(`/api/clients/${client.id}`)
      .withBody({ lastName: 'Changed' })
      .expectStatus(403);
    await app
      .asDiagnostics()
      .delete(`/api/clients/${client.id}`)
      .expectStatus(403);
    await app
      .asDiagnostics()
      .post('/api/daily-tasks/trigger/backup')
      .expectStatus(403);

    const unchanged = await app.prisma.client.findMany();
    expect(unchanged).toEqual([client]);
  });

  it('gets the PDF files, which MCP does not offer', async () => {
    // validation runs after the guards, so a 400 or 404 proves the role was accepted
    await app
      .asDiagnostics()
      .post('/api/documents/bulk-pdf')
      .withBody({ ids: ['not-a-number'] })
      .expectStatus(400);
    await app.asDiagnostics().get('/api/documents/1/pdf').expectStatus(404);
  });

  it('rejects a login cookie with the earlier name of the role', async () => {
    // it would otherwise count as a role without limits
    const oldJwt = await app
      .get(JwtService)
      .signAsync(
        { sub: 0, userName: 'reader', role: 'readonly' },
        { expiresIn: '12h', secret: app.env('JWT_SECRET') },
      );

    await pactum
      .spec()
      .post('/api/clients')
      .withBody({ lastName: 'New' })
      .withCookies(AUTH_JWT_COOKIE_KEY, oldJwt)
      .expectStatus(401);
    expect(await app.prisma.client.count()).toBe(0);
  });

  it('keeps the diagnostics role when the token is renewed', async () => {
    // a token close to expiry gets renewed on the next request
    const expiringJwt = await app.get(JwtService).signAsync(
      {
        sub: 0,
        userName: app.env('DIAGNOSTICS_USERNAME'),
        role: DIAGNOSTICS_ROLE,
      },
      { expiresIn: '1h', secret: app.env('JWT_SECRET') },
    );

    const response = (await pactum
      .spec()
      .get('/api/auth/me')
      .withCookies(AUTH_JWT_COOKIE_KEY, expiringJwt)
      .expectStatus(200)) as IncomingMessage;

    const renewedJwt = response.headers['set-cookie']![0].split(';')[0].slice(
      `${AUTH_JWT_COOKIE_KEY}=`.length,
    );
    expect(renewedJwt).not.toBe(expiringJwt);

    await pactum
      .spec()
      .post('/api/clients')
      .withBody({ lastName: 'New' })
      .withCookies(AUTH_JWT_COOKIE_KEY, renewedJwt)
      .expectStatus(403);
  });
});
