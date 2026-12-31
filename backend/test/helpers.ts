import { INestApplication, Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import pactum from 'pactum';
import { afterAll, beforeAll, beforeEach } from 'vitest';

import { configureApp } from '@/src/app-setup';
import { AppModule } from '@/src/app.module';
import { ADMINISTRATION_ROLE, DIAGNOSTICS_ROLE } from '@/src/auth/auth.dto';
import { AuthService } from '@/src/auth/auth.service';
import { AUTH_JWT_COOKIE_KEY } from '@/src/config';
import { PrismaService } from '@/src/prisma/prisma.service';

export async function resetDatabase(prisma: PrismaService) {
  return prisma.$transaction([
    prisma.document.deleteMany(),
    prisma.order.deleteMany(),
    prisma.article.deleteMany(),
    prisma.car.deleteMany(),
    prisma.client.deleteMany(),
    prisma.lastPageLoad.deleteMany(),
    prisma.oAuthGrant.deleteMany(),
  ]);
}

/**
 * Starts the whole app once for the tests of a file, points pactum at it and closes it afterwards.
 * By default the database is emptied before each test.
 * The returned fields are only available inside hooks and tests.
 */
export function setupTestApp({ resetDb = true } = {}) {
  let app: INestApplication;
  let userJwt: string;
  let administrationJwt: string;
  let diagnosticsJwt: string;

  const testApp = {
    get: <T>(type: Type<T>): T => app.get(type),
    get prisma() {
      return app.get(PrismaService);
    },
    /** A setting from the test environment file */
    env: (name: string) => app.get(ConfigService).getOrThrow<string>(name),
    /** A pactum request with the login cookie of the workshop user */
    asUser: () => pactum.spec().withCookies(AUTH_JWT_COOKIE_KEY, userJwt),
    /** A pactum request with the login cookie of the administration user */
    asAdministration: () =>
      pactum.spec().withCookies(AUTH_JWT_COOKIE_KEY, administrationJwt),
    /** A pactum request with the login cookie of the diagnostics user */
    asDiagnostics: () =>
      pactum.spec().withCookies(AUTH_JWT_COOKIE_KEY, diagnosticsJwt),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    const port = testApp.env('PORT');
    await app.listen(port);
    pactum.request.setBaseUrl(`http://localhost:${port}`);

    const auth = app.get(AuthService);
    userJwt = await auth.getSignedToken(testApp.env('USERNAME'));
    administrationJwt = await auth.getSignedToken(
      testApp.env('ADMINISTRATION_USERNAME'),
      ADMINISTRATION_ROLE,
    );
    diagnosticsJwt = await auth.getSignedToken(
      testApp.env('DIAGNOSTICS_USERNAME'),
      DIAGNOSTICS_ROLE,
    );
  });

  if (resetDb) {
    beforeEach(async () => {
      await resetDatabase(testApp.prisma);
    });
  }

  afterAll(async () => {
    await app.close();
    await testApp.prisma.$disconnect();
  });

  return testApp;
}
