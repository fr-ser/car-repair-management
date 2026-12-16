import { describe, expect, it } from 'vitest';

import { validate } from './config';

describe('validate config', () => {
  // the unit tests run with .env.test loaded, which is a complete config
  const env = { ...process.env } as Record<string, unknown>;

  it('accepts a config with and without the optional users', () => {
    expect(() => validate(env)).not.toThrow();
    expect(() =>
      validate({
        ...env,
        ADMINISTRATION_USERNAME: undefined,
        ADMINISTRATION_PASSWORD: undefined,
        READONLY_USERNAME: undefined,
        READONLY_PASSWORD: undefined,
      }),
    ).not.toThrow();
  });

  it.each(['ADMINISTRATION_PASSWORD', 'READONLY_PASSWORD'])(
    'requires the username together with %s',
    (name) => {
      expect(() => validate({ ...env, [name]: undefined })).toThrow(
        'must be set together',
      );
    },
  );

  it.each([
    ['ADMINISTRATION_USERNAME', 'USERNAME'],
    ['READONLY_USERNAME', 'USERNAME'],
    ['READONLY_USERNAME', 'ADMINISTRATION_USERNAME'],
  ])('rejects %s equal to %s', (name, other) => {
    expect(() => validate({ ...env, [name]: env[other] })).toThrow(
      'must differ',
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

  it('accepts only an http(s) URL for PUBLIC_URL', () => {
    expect(() =>
      validate({ ...env, PUBLIC_URL: 'https://example.com' }),
    ).not.toThrow();
    expect(() => validate({ ...env, PUBLIC_URL: 'example.com' })).toThrow(
      'PUBLIC_URL',
    );
    expect(() => validate({ ...env, PUBLIC_URL: 'ftp://example.com' })).toThrow(
      'PUBLIC_URL',
    );
  });

  it('requires the dynamic DNS key and host together', () => {
    const dynDns = { DYNDNS_API_KEY: 'key', DYNDNS_HOST: 'example.run.place' };
    expect(() => validate({ ...env, ...dynDns })).not.toThrow();
    expect(() =>
      validate({ ...env, ...dynDns, DYNDNS_HOST: undefined }),
    ).toThrow('must be set together');
    expect(() =>
      validate({ ...env, ...dynDns, DYNDNS_HOST: 'https://example.com' }),
    ).toThrow('DYNDNS_HOST');
  });
});
