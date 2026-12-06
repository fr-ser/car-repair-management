import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { READ_ONLY_ROLE } from '@/src/auth/auth.dto';
import { AuthService } from '@/src/auth/auth.service';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp, resetDatabase } from './helpers';

describe('Read-only user e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let config: ConfigService;
  let jwt: string;

  beforeAll(async () => {
    [, app] = await createTestClientApp();
    prisma = app.get(PrismaService);
    config = app.get(ConfigService);
    jwt = await app
      .get(AuthService)
      .getSignedToken(config.getOrThrow('READONLY_USERNAME'), READ_ONLY_ROLE);
    pactum.request.setBaseUrl(`http://localhost:${config.get('PORT')}`);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('signs in with the read-only credentials', async () => {
    const response = (await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody({
        userName: config.getOrThrow('READONLY_USERNAME'),
        password: config.getOrThrow('READONLY_PASSWORD'),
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
        userName: config.getOrThrow('READONLY_USERNAME'),
        password: config.getOrThrow('PASSWORD'),
      })
      .expectStatus(403);
  });

  it('reads data', async () => {
    const client = await prisma.client.create({ data: { lastName: 'Reader' } });

    await pactum
      .spec()
      .get('/api/clients')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200);
    await pactum
      .spec()
      .get(`/api/clients/${client.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(200)
      .expectJsonLike({ lastName: 'Reader' });
  });

  it('may not create, change or delete data', async () => {
    const client = await prisma.client.create({ data: { lastName: 'Reader' } });

    await pactum
      .spec()
      .post('/api/clients')
      .withBody({ lastName: 'New' })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(403);
    await pactum
      .spec()
      .patch(`/api/clients/${client.id}`)
      .withBody({ lastName: 'Changed' })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(403);
    await pactum
      .spec()
      .delete(`/api/clients/${client.id}`)
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(403);
    await pactum
      .spec()
      .post('/api/daily-tasks/trigger/backup')
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(403);

    const unchanged = await prisma.client.findMany();
    expect(unchanged).toEqual([client]);
  });

  it('may call POST endpoints that only read data', async () => {
    // validation runs after the guards, so a 400 proves the role was accepted
    await pactum
      .spec()
      .post('/api/documents/bulk-pdf')
      .withBody({ ids: ['not-a-number'] })
      .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
      .expectStatus(400);
  });

  it('keeps the read-only role when the token is renewed', async () => {
    // a token close to expiry gets renewed on the next request
    const expiringJwt = await app.get(JwtService).signAsync(
      {
        sub: 0,
        userName: config.getOrThrow<string>('READONLY_USERNAME'),
        role: READ_ONLY_ROLE,
      },
      { expiresIn: '1h', secret: config.getOrThrow<string>('JWT_SECRET') },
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
