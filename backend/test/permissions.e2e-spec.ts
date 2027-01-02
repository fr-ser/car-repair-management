import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '@/src/auth/auth.service';
import { PERMISSION, type Permission } from '@/src/auth/permissions';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';

import { setupTestApp } from './helpers';

/** Without the debug tools */
const WORKSHOP = [PERMISSION.DATA_EDIT, PERMISSION.DATA_DELETE];

describe('Permissions e2e', () => {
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
    ['USERNAME', 'PASSWORD', WORKSHOP],
    [
      'ADMINISTRATION_USERNAME',
      'ADMINISTRATION_PASSWORD',
      Object.values(PERMISSION),
    ],
  ])(
    'signs in with %s and returns the permissions',
    async (userNameKey, passwordKey, permissions) => {
      const token = await signIn(app.env(userNameKey), app.env(passwordKey));

      await pactum
        .spec()
        .get('/api/auth/me')
        .withCookies(AUTH_JWT_COOKIE_KEY, token)
        .expectStatus(200)
        .expectJson({ userName: app.env(userNameKey), permissions });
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

  describe('of a limited user', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    /** The workshop user with other permissions, as no configured login is limited */
    function limitUser(permissions: Permission[]) {
      const auth = app.get(AuthService);
      const user = auth.findUser(app.env('USERNAME'))!;
      vi.spyOn(auth, 'findUser').mockReturnValue({ ...user, permissions });
    }

    /** Whether the user may use the endpoint; the answer to an empty or wrong request does not matter */
    async function isAllowed(method: string, path: string) {
      const response = (await app
        .asUser()
        .withMethod(method)
        .withPath(path)) as IncomingMessage;
      return response.statusCode !== 403;
    }

    const READING = [
      ['GET', '/api/clients'],
      ['GET', '/api/orders'],
      ['POST', '/api/documents/bulk-pdf'],
      ['POST', '/api/auth/device'],
      ['POST', '/api/oauth/authorization'],
    ];
    const EDITING = [
      ['POST', '/api/clients'],
      ['PATCH', '/api/clients/1'],
      ['POST', '/api/cars'],
      ['PATCH', '/api/cars/1'],
      ['POST', '/api/orders'],
      ['PATCH', '/api/orders/1'],
      ['POST', '/api/articles'],
      ['PATCH', '/api/articles/1'],
      ['POST', '/api/documents'],
    ];
    const DELETING = [
      ['DELETE', '/api/clients/1'],
      ['DELETE', '/api/cars/1'],
      ['DELETE', '/api/orders/1'],
      ['DELETE', '/api/articles/1'],
      ['DELETE', '/api/documents/1'],
    ];
    const DEBUGGING = [
      ['GET', '/api/logs'],
      ['POST', '/api/sql'],
      ['GET', '/api/database-overview'],
      ['GET', '/api/fail2ban/status'],
      ['GET', '/api/oauth/connections'],
      ['DELETE', '/api/oauth/connections/1'],
    ];
    const ALL = [...READING, ...EDITING, ...DELETING, ...DEBUGGING];

    it.each<[string, Permission[], string[][]]>([
      ['no permission', [], []],
      ['data:edit', [PERMISSION.DATA_EDIT], EDITING],
      ['data:delete', [PERMISSION.DATA_DELETE], DELETING],
      ['debug', [PERMISSION.DEBUG], DEBUGGING],
    ])('with %s open only what it allows', async (_, permissions, allowed) => {
      limitUser(permissions);

      const open: string[][] = [];
      for (const [method, path] of ALL) {
        if (await isAllowed(method, path)) open.push([method, path]);
      }
      expect(open).toEqual([...READING, ...allowed]);
    });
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

    it('cannot choose other permissions', async () => {
      const token = await signToken({
        permissions: [PERMISSION.DEBUG],
      });
      await getMe(token)
        .expectStatus(200)
        .expectJson({ userName: app.env('USERNAME'), permissions: WORKSHOP });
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
        .expectJson({ userName: app.env('USERNAME'), permissions: WORKSHOP });
    });
  });
});
