import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { describe, expect, it } from 'vitest';

import { AUTH_JWT_COOKIE_KEY } from '@/src/config';

import { setupTestApp } from './helpers';

describe('Auth e2e', () => {
  const app = setupTestApp({ resetDb: false });

  const credentials = () => ({
    userName: app.env('USERNAME'),
    password: app.env('PASSWORD'),
  });

  it('should sign in with right credentials and set JWT cookie', async () => {
    const response = (await pactum
      .spec()
      .post('/api/auth/sign-in')
      .withBody(credentials())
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
      .withBody({ ...credentials(), password: 'wrong' })
      .expectStatus(403);
  });

  it('should block access to protected endpoints without cookie', async () => {
    await pactum.spec().get('/api/articles').expectStatus(401);
  });

  it('should allow access to protected endpoints with valid cookie', async () => {
    await app.asAdmin().get('/api/articles').expectStatus(200);
  });
});
