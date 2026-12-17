import { Logger } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import {
  type MockInstance,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { markInvalidCredentials } from '@/src/auth/invalid-credentials';

import { initRequestLogger, requestLogger } from './request-logger';

vi.mock('@/src/config', () => ({
  AUTH_JWT_COOKIE_KEY: 'car_app_jwt',
  getConfig: () => ({
    DISABLE_REQUEST_LOGGING: false,
    LOG_ASSET_REQUESTS: false,
  }),
}));

function createApp(
  status: number,
  requestType: string,
  userName?: string,
  { invalidCredentials = false } = {},
) {
  const app = express();
  app.use(requestLogger);
  app.use(cookieParser());
  app.use((req, res) => {
    // like the auth guard after a successful sign-in
    if (userName) req.user = { userName };
    // like the sign-in or the auth guard after checking a password
    if (invalidCredentials) markInvalidCredentials(res);
    res.locals['requestType'] = requestType;
    res.status(status).end();
  });
  return app;
}

describe('requestLogger', () => {
  type LogMethod = MockInstance<Logger['log']>;
  let log: LogMethod;
  let warn: LogMethod;
  let error: LogMethod;

  beforeEach(() => {
    log = vi.spyOn(Logger.prototype, 'log');
    warn = vi.spyOn(Logger.prototype, 'warn');
    error = vi.spyOn(Logger.prototype, 'error');
    initRequestLogger(new Logger('HTTP'));
  });

  // morgan writes the line once the response has finished, which can be after the client got it
  const loggedLine = async (spy: LogMethod) => {
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    return spy.mock.calls[0][0] as string;
  };

  it('logs successful requests at log level', async () => {
    await request(createApp(200, 'api')).get('/api/orders');

    expect(await loggedLine(log)).toMatch(
      /^\[api\] +\S+ \S+ - GET \/api\/orders - status:200 /,
    );
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('logs client errors at log level', async () => {
    await request(createApp(404, 'api')).get('/api/orders/1');

    expect(await loggedLine(log)).toContain('status:404');
  });

  it('logs scanners at warn level without the sentinel', async () => {
    await request(createApp(401, 'scanner')).get('/.env');

    expect(await loggedLine(warn)).toMatch(/^\[scanner\] /);
    expect(log).not.toHaveBeenCalled();
  });

  it('logs server errors at error level, even for scanners', async () => {
    await request(createApp(500, 'api')).get('/api/orders');
    expect(await loggedLine(error)).toMatch(/^\[api\] .*status:500 /);

    error.mockClear();
    await request(createApp(503, 'scanner')).get('/.env');
    expect(await loggedLine(error)).toMatch(/^\[scanner\] .*status:503 /);
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  describe('user', () => {
    it('logs the signed-in user', async () => {
      await request(createApp(200, 'api', 'admin')).get('/api/orders');

      expect(await loggedLine(log)).toMatch(/ admin GET \/api\/orders /);
    });

    it('logs rejected credentials at warn level, for fail2ban', async () => {
      await request(
        createApp(401, 'api', undefined, { invalidCredentials: true }),
      ).post('/api/auth/sign-in');

      expect(await loggedLine(warn)).toMatch(
        /^\[api\] .* invalid-credentials POST \/api\/auth\/sign-in - status:401 /,
      );
      expect(log).not.toHaveBeenCalled();
    });

    it('logs a rejected login cookie as an invalid token, not as invalid credentials', async () => {
      await request(createApp(401, 'api'))
        .get('/api/orders')
        .set('Cookie', 'car_app_jwt=expired');

      expect(await loggedLine(log)).toMatch(
        / invalid-token GET \/api\/orders /,
      );
      expect(warn).not.toHaveBeenCalled();
    });

    it('logs a dash without credentials or for unauthenticated pages', async () => {
      await request(createApp(401, 'api')).get('/api/orders');
      expect(await loggedLine(log)).toMatch(/ - GET \/api\/orders /);

      // the cookie is sent with every request, but only API requests check it
      log.mockClear();
      await request(createApp(200, 'spa'))
        .get('/')
        .set('Cookie', 'car_app_jwt=x');
      expect(await loggedLine(log)).toMatch(/ - GET \/ /);
    });
  });
});
