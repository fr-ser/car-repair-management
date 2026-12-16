import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { describe, it } from 'vitest';

import {
  ADMINISTRATION_ROLE,
  READ_ONLY_ROLE,
  USER_ROLE,
} from '@/src/auth/auth.dto';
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
    ['READONLY_USERNAME', 'READONLY_PASSWORD', READ_ONLY_ROLE],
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
      .expectStatus(403);
  });

  it('lets the administration user change data', async () => {
    await app
      .asAdministration()
      .post('/api/clients')
      .withBody({ firstName: 'Administration', phoneNumber: '+491234567890' })
      .expectStatus(201);
  });

  it.each([undefined, 'admin'])(
    'treats a token with the old role %s as the workshop user',
    async (role) => {
      const token = await app
        .get(JwtService)
        .signAsync(
          { sub: 0, userName: app.env('USERNAME'), role },
          { secret: app.env('JWT_SECRET'), expiresIn: '1h' },
        );

      await pactum
        .spec()
        .get('/api/auth/me')
        .withCookies(AUTH_JWT_COOKIE_KEY, token)
        .expectStatus(200)
        .expectJsonLike({ role: USER_ROLE });
      await pactum
        .spec()
        .get('/api/logs')
        .withCookies(AUTH_JWT_COOKIE_KEY, token)
        .expectStatus(403);
    },
  );
});
