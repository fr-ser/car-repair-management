import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LoginDto } from '@/src/auth/auth.dto';
import { AuthService } from '@/src/auth/auth.service';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';

import { createTestClientApp, resetDatabase } from './helpers';

describe('Auth e2e', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let config: ConfigService;

  beforeAll(async () => {
    [, app] = await createTestClientApp();

    prisma = app.get(PrismaService);
    config = app.get(ConfigService);
    pactum.request.setBaseUrl(`http://localhost:${config.get('PORT')}`);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  describe('Authentication', () => {
    let testCredentials: LoginDto;

    beforeAll(() => {
      testCredentials = {
        userName: config.getOrThrow('USERNAME'),
        password: config.getOrThrow('PASSWORD'),
      };
    });

    it('should sign in with right credentials and set JWT cookie', async () => {
      const response = (await pactum
        .spec()
        .post('/api/auth/sign-in')
        .withBody(testCredentials)
        .expectStatus(201)) as IncomingMessage;

      const cookies = response.headers['set-cookie'];
      expect(cookies).toHaveLength(1);
      expect(cookies![0]).toContain(`${AUTH_JWT_COOKIE_KEY}=`);
      expect(cookies![0]).toContain('HttpOnly');
      expect(cookies![0]).toContain('SameSite=Strict');
    });

    it('should clear the JWT cookie on sign out, even without a valid token', async () => {
      const response = (await pactum
        .spec()
        .post('/api/auth/sign-out')
        .expectStatus(204)) as IncomingMessage;

      const cookies = response.headers['set-cookie'];
      expect(cookies).toHaveLength(1);
      expect(cookies![0]).toContain(`${AUTH_JWT_COOKIE_KEY}=;`);
      expect(cookies![0]).toContain('Expires=Thu, 01 Jan 1970');
    });

    it('should not sign in with wrong credentials', async () => {
      await pactum
        .spec()
        .post('/api/auth/sign-in')
        .withBody({ ...testCredentials, password: 'wrong' })
        .expectStatus(403);
    });

    describe('JWT Authentication Guard with Cookies', () => {
      it('should block access to protected endpoints without cookie', async () => {
        await pactum.spec().get('/api/articles').expectStatus(401);
      });

      it('should allow access to protected endpoints with valid cookie', async () => {
        const jwt = await app
          .get(AuthService)
          .getSignedToken(testCredentials.userName);

        await pactum
          .spec()
          .get('/api/articles')
          .withCookies(AUTH_JWT_COOKIE_KEY, jwt)
          .expectStatus(200);
      });
    });
  });
});
