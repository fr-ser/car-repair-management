import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ADMINISTRATION_ROLE, USER_ROLE } from '@/src/auth/auth.dto';
import { AuthService } from '@/src/auth/auth.service';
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

  describe('login cookie', () => {
    /** A cookie of the workshop user, which can differ from the one that the sign-in sets */
    async function signToken(
      changes: object = {},
      expiresIn: '1h' | '12h' = '12h',
    ) {
      const userName = app.env('USERNAME');
      const credentialsHash = app.get(AuthService).credentialsHash(userName);
      return app
        .get(JwtService)
        .signAsync(
          { userName, credentialsHash, ...changes },
          { expiresIn, secret: app.env('JWT_SECRET') },
        );
    }

    const getMe = (token: string) =>
      pactum.spec().get('/api/auth/me').withCookies(AUTH_JWT_COOKIE_KEY, token);

    /** Changes a login while the app runs, like a restart with another environment file */
    function changeSettings(settings: Record<string, string | undefined>) {
      const config = app.get(ConfigService);
      const getOrThrow = config.getOrThrow.bind(config) as (
        key: string,
      ) => unknown;
      const get = config.get.bind(config) as (key: string) => unknown;
      vi.spyOn(config, 'getOrThrow').mockImplementation((key: string) =>
        key in settings ? settings[key] : getOrThrow(key),
      );
      vi.spyOn(config, 'get').mockImplementation((key: string) =>
        key in settings ? settings[key] : get(key),
      );
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('ends when the password changes, also if it is about to be renewed', async () => {
      const token = await signIn(app.env('USERNAME'), app.env('PASSWORD'));
      const expiringToken = await signToken({}, '1h');
      await getMe(token).expectStatus(200);

      changeSettings({ PASSWORD: 'new password' });

      await getMe(token).expectStatus(401);
      const response = (await getMe(expiringToken).expectStatus(
        401,
      )) as IncomingMessage;
      expect(response.headers['set-cookie']).toBeUndefined();
      await getMe(
        await signIn(app.env('USERNAME'), 'new password'),
      ).expectStatus(200);
    });

    it('ends when the login is removed, but not for the other users', async () => {
      const token = await signIn(
        app.env('ADMINISTRATION_USERNAME'),
        app.env('ADMINISTRATION_PASSWORD'),
      );
      await getMe(token).expectStatus(200);

      changeSettings({
        ADMINISTRATION_USERNAME: undefined,
        ADMINISTRATION_PASSWORD: undefined,
      });

      await getMe(token).expectStatus(401);
      await getMe(await signToken()).expectStatus(200);
    });

    it.each([
      ['of an unknown user', { userName: 'reader' }],
      ['from before it had the hash', { credentialsHash: undefined }],
      [
        'of an unknown user without the hash',
        { userName: 'reader', credentialsHash: undefined },
      ],
    ])('is rejected if it is one %s', async (_, changes) => {
      await pactum
        .spec()
        .post('/api/clients')
        .withBody({ lastName: 'New' })
        .withCookies(AUTH_JWT_COOKIE_KEY, await signToken(changes))
        .expectStatus(401);
      expect(await app.prisma.client.count()).toBe(0);
    });

    it('cannot choose another role', async () => {
      const token = await signToken({ role: ADMINISTRATION_ROLE });
      await getMe(token).expectStatus(200).expectJsonLike({ role: USER_ROLE });
    });

    it('keeps the user when it is renewed', async () => {
      // a token close to expiry gets renewed on the next request
      const expiringJwt = await signToken({}, '1h');
      const response = (await getMe(expiringJwt).expectStatus(
        200,
      )) as IncomingMessage;

      const renewedJwt = response.headers['set-cookie']![0].split(';')[0].slice(
        `${AUTH_JWT_COOKIE_KEY}=`.length,
      );
      expect(renewedJwt).not.toBe(expiringJwt);
      await getMe(renewedJwt)
        .expectStatus(200)
        .expectJson({ userName: app.env('USERNAME'), role: USER_ROLE });
    });
  });
});
