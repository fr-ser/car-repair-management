import { describe, expect, it } from 'vitest';

import { validate } from './config';

describe('validate config', () => {
  // the unit tests run with .env.test loaded, which is a complete config
  const env = { ...process.env } as Record<string, unknown>;

  it('accepts a config with and without a read-only user', () => {
    expect(() => validate(env)).not.toThrow();
    expect(() =>
      validate({
        ...env,
        READONLY_USERNAME: undefined,
        READONLY_PASSWORD: undefined,
      }),
    ).not.toThrow();
  });

  it('requires the read-only username and password together', () => {
    expect(() => validate({ ...env, READONLY_PASSWORD: undefined })).toThrow(
      'must be set together',
    );
  });

  it('rejects a read-only user with the admin username', () => {
    expect(() => validate({ ...env, READONLY_USERNAME: env.USERNAME })).toThrow(
      'must differ from USERNAME',
    );
  });

  it.each(['DATABASE_URL', 'APP_MAIL_HOST', 'DROPBOX_REFRESH_TOKEN'])(
    'requires %s at startup',
    (name) => {
      expect(() => validate({ ...env, [name]: undefined })).toThrow(name);
    },
  );

  it('rejects an invalid mail port or login throttle limit', () => {
    expect(() => validate({ ...env, APP_MAIL_PORT: 'smtp' })).toThrow(
      'APP_MAIL_PORT',
    );
    expect(() =>
      validate({ ...env, LOGIN_THROTTLE_LIMIT_PER_MINUTE: '0' }),
    ).toThrow('LOGIN_THROTTLE_LIMIT_PER_MINUTE');
  });

  it('requires the HTTPS port and certificate paths only with USE_HTTPS', () => {
    const https = {
      USE_HTTPS: 'true',
      HTTPS_PORT: '8443',
      HTTPS_KEY_PATH: '/certificates/privkey.pem',
      HTTPS_CERT_PATH: '/certificates/fullchain.pem',
    };
    expect(() => validate({ ...env, USE_HTTPS: 'false' })).not.toThrow();
    expect(() => validate({ ...env, ...https })).not.toThrow();
    for (const name of ['HTTPS_PORT', 'HTTPS_KEY_PATH', 'HTTPS_CERT_PATH']) {
      expect(() => validate({ ...env, ...https, [name]: undefined })).toThrow(
        name,
      );
    }
  });

  it('accepts only http(s) URLs for PUBLIC_URL and DYNDNS_UPDATE_URL', () => {
    for (const name of ['PUBLIC_URL', 'DYNDNS_UPDATE_URL']) {
      expect(() =>
        validate({ ...env, [name]: 'https://example.com/update?token=a' }),
      ).not.toThrow();
      expect(() => validate({ ...env, [name]: 'example.com' })).toThrow(name);
      expect(() => validate({ ...env, [name]: 'ftp://example.com' })).toThrow(
        name,
      );
    }
  });
});
