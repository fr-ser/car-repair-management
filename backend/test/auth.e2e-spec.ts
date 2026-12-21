import { Logger } from '@nestjs/common';
import { IncomingMessage } from 'http';
import pactum from 'pactum';
import { afterEach, describe, expect, it, vi } from 'vitest';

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
      .expectStatus(401);
  });

  it('should block access to protected endpoints without cookie', async () => {
    await pactum.spec().get('/api/articles').expectStatus(401);
  });

  it('should allow access to protected endpoints with valid cookie', async () => {
    await app.asUser().get('/api/articles').expectStatus(200);
  });

  describe('device', () => {
    const device = {
      screenWidth: 375,
      screenHeight: 667,
      windowWidth: 375,
      windowHeight: 548,
      pixelRatio: 2,
      touchPoints: 5,
    };
    const iPhoneUserAgent =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 ' +
      '(KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const deviceLines = (log: { mock: { calls: unknown[][] } }) =>
      log.mock.calls
        .map(([line]) => String(line))
        .filter((line) => line.includes('Device of'));

    it('logs the device of the signed-in user', async () => {
      const log = vi.spyOn(Logger.prototype, 'log');
      await app
        .asUser()
        .post('/api/auth/device')
        .withHeaders('User-Agent', iPhoneUserAgent)
        .withBody(device)
        .expectStatus(204);

      expect(deviceLines(log)).toEqual([
        `Device of ${app.env('USERNAME')}: mobile, iOS 26.0, Safari 26.0, screen 375x667, ` +
          `window 375x548, pixel ratio 2, touch points 5, user agent "${iPhoneUserAgent}"`,
      ]);
    });

    it('lets the read-only user report the device', async () => {
      await app
        .asReadOnly()
        .post('/api/auth/device')
        .withBody(device)
        .expectStatus(204);
    });

    it('rejects an invalid device', async () => {
      const log = vi.spyOn(Logger.prototype, 'log');
      for (const body of [
        { ...device, screenWidth: -1 },
        { ...device, model: 'iPhone' },
        {},
      ]) {
        await app
          .asUser()
          .post('/api/auth/device')
          .withBody(body)
          .expectStatus(400);
      }
      expect(deviceLines(log)).toEqual([]);
    });

    it('requires a signed-in user', async () => {
      await pactum
        .spec()
        .post('/api/auth/device')
        .withBody(device)
        .expectStatus(401);
    });
  });
});
