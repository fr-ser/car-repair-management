import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { describe, expect, it } from 'vitest';

import { ADMINISTRATION_ROLE, USER_ROLE } from '@/src/auth/auth.dto';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';

import { setupTestApp } from './helpers';

describe('User roles e2e', () => {
  const app = setupTestApp();

  async function signIn(userName: string, password: string) {
    const response = (await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody({ userName, password })
      .expectStatus(201)) as IncomingMessage;
    const cookie = response.headers['set-cookie']![0];
    return cookie.slice(`${AUTH_JWT_COOKIE_KEY}=`.length, cookie.indexOf(';'));
  }

  it.each([
    ['USERNAME', 'PASSWORD', USER_ROLE],
    ['ADMINISTRATION_USERNAME', 'ADMINISTRATION_PASSWORD', ADMINISTRATION_ROLE],
  ])(
    'signs in with %s and returns the role %s',
    async (userNameKey, passwordKey, role) => {
      const token = await signIn(app.env(userNameKey), app.env(passwordKey));

      await pactum
        .spec()
        .get('/api/auth/me')
        .withCookies(AUTH_JWT_COOKIE_KEY, token)
        .expectStatus(200)
        .expectJson({ userName: app.env(userNameKey), role });
    },
  );

  it('does not accept the user password for the administration user', async () => {
    await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody({
        userName: app.env('ADMINISTRATION_USERNAME'),
        password: app.env('PASSWORD'),
      })
      .expectStatus(401);
  });

  it('lets the administration user change data', async () => {
    await app
      .asAdministration()
      .post('/api/clients')
      .withBody({ firstName: 'Administration', phoneNumber: '+491234567890' })
      .expectStatus(201);
  });

  it.each(['readonly', 'diagnostics'])(
    'rejects a login cookie with the former role %s',
    async (role) => {
      // it would otherwise count as a role without limits
      const oldJwt = await app
        .get(JwtService)
        .signAsync(
          { sub: 0, userName: 'reader', role },
          { expiresIn: '12h', secret: app.env('JWT_SECRET') },
        );

      await pactum
        .spec()
        .post('/api/clients')
        .withBody({ lastName: 'New' })
        .withCookies(AUTH_JWT_COOKIE_KEY, oldJwt)
        .expectStatus(401);
      expect(await app.prisma.client.count()).toBe(0);
    },
  );

  it('keeps the role when the token is renewed', async () => {
    // a token close to expiry gets renewed on the next request
    const expiringJwt = await app
      .get(JwtService)
      .signAsync(
        { sub: 0, userName: app.env('USERNAME'), role: USER_ROLE },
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
      .get('/api/auth/me')
      .withCookies(AUTH_JWT_COOKIE_KEY, renewedJwt)
      .expectStatus(200)
      .expectJsonLike({ role: USER_ROLE });
  });
});
