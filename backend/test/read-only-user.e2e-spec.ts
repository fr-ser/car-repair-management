import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { describe, expect, it } from 'vitest';

import { READ_ONLY_ROLE } from '@/src/auth/auth.dto';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';

import { setupTestApp } from './helpers';

describe('Read-only user e2e', () => {
  const app = setupTestApp();

  it('signs in with the read-only credentials', async () => {
    const response = (await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody({
        userName: app.env('READONLY_USERNAME'),
        password: app.env('READONLY_PASSWORD'),
      })
      .expectStatus(201)) as IncomingMessage;

    expect(response.headers['set-cookie']![0]).toContain(
      `${AUTH_JWT_COOKIE_KEY}=`,
    );
  });

  it('does not accept the admin password for the read-only user', async () => {
    await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody({
        userName: app.env('READONLY_USERNAME'),
        password: app.env('PASSWORD'),
      })
      .expectStatus(401);
  });

  it('reads data', async () => {
    const client = await app.prisma.client.create({
      data: { lastName: 'Reader' },
    });

    await app.asReadOnly().get('/api/clients').expectStatus(200);
    await app
      .asReadOnly()
      .get(`/api/clients/${client.id}`)
      .expectStatus(200)
      .expectJsonLike({ lastName: 'Reader' });
  });

  it('may not create, change or delete data', async () => {
    const client = await app.prisma.client.create({
      data: { lastName: 'Reader' },
    });

    await app
      .asReadOnly()
      .post('/api/clients')
      .withBody({ lastName: 'New' })
      .expectStatus(403);
    await app
      .asReadOnly()
      .patch(`/api/clients/${client.id}`)
      .withBody({ lastName: 'Changed' })
      .expectStatus(403);
    await app
      .asReadOnly()
      .delete(`/api/clients/${client.id}`)
      .expectStatus(403);
    await app
      .asReadOnly()
      .post('/api/daily-tasks/trigger/backup')
      .expectStatus(403);

    const unchanged = await app.prisma.client.findMany();
    expect(unchanged).toEqual([client]);
  });

  it('may call POST endpoints that only read data', async () => {
    // validation runs after the guards, so a 400 proves the role was accepted
    await app
      .asReadOnly()
      .post('/api/documents/bulk-pdf')
      .withBody({ ids: ['not-a-number'] })
      .expectStatus(400);
  });

  it('keeps the read-only role when the token is renewed', async () => {
    // a token close to expiry gets renewed on the next request
    const expiringJwt = await app.get(JwtService).signAsync(
      {
        sub: 0,
        userName: app.env('READONLY_USERNAME'),
        role: READ_ONLY_ROLE,
      },
      { expiresIn: '1h', secret: app.env('JWT_SECRET') },
    );

    const response = (await pactum
      .spec()
      .get('/api/clients')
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
