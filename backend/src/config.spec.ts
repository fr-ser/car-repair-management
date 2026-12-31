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
        DIAGNOSTICS_USERNAME: undefined,
        DIAGNOSTICS_PASSWORD: undefined,
      }),
    ).not.toThrow();
  });

  it('still starts with the earlier names of the diagnostics variables', () => {
    expect(() =>
      validate({
        ...env,
        DIAGNOSTICS_USERNAME: undefined,
        DIAGNOSTICS_PASSWORD: undefined,
        READONLY_USERNAME: 'reader',
        READONLY_PASSWORD: 'secret',
      }),
    ).not.toThrow();
  });

  it.each(['ADMINISTRATION_PASSWORD', 'DIAGNOSTICS_PASSWORD'])(
    'requires the username together with %s',
    (name) => {
      expect(() => validate({ ...env, [name]: undefined })).toThrow(
        'must be set together',
      );
    },
  );

  it.each([
    ['ADMINISTRATION_USERNAME', 'USERNAME'],
    ['DIAGNOSTICS_USERNAME', 'USERNAME'],
    ['DIAGNOSTICS_USERNAME', 'ADMINISTRATION_USERNAME'],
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

  it.each([
    'https://example.com',
    'https://example.com/',
    'https://example.com:8443',
    'http://localhost:5173',
  ])('accepts %s as MCP_PUBLIC_URL', (url) => {
    expect(() => validate({ ...env, MCP_PUBLIC_URL: url })).not.toThrow();
  });

  it.each([
    'http://example.com',
    'http://192.168.178.20:8080',
    'https://example.com/app',
    'example.com',
  ])('rejects %s as MCP_PUBLIC_URL', (url) => {
    expect(() => validate({ ...env, MCP_PUBLIC_URL: url })).toThrow(
      'MCP_PUBLIC_URL',
    );
  });

  it('rejects an invalid mail port', () => {
    expect(() => validate({ ...env, APP_MAIL_PORT: 'smtp' })).toThrow(
      'APP_MAIL_PORT',
    );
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

  it.each([
    ['true', true],
    ['false', false],
    [undefined, false],
  ])('reads the switch %s as %s', (value, expected) => {
    const names = [
      'BLOCK_NON_BROWSERS',
      'DISABLE_REQUEST_LOGGING',
      'LOG_ASSET_REQUESTS',
    ] as const;
    const config = validate({
      ...env,
      ...Object.fromEntries(names.map((name) => [name, value])),
    });
    expect(names.map((name) => config[name])).toEqual(
      names.map(() => expected),
    );
  });

  it('reads the public HTTPS port, by default 443', () => {
    expect(
      validate({ ...env, HTTPS_PUBLIC_PORT: undefined }).HTTPS_PUBLIC_PORT,
    ).toBe(443);
    expect(
      validate({ ...env, HTTPS_PUBLIC_PORT: '8443' }).HTTPS_PUBLIC_PORT,
    ).toBe(8443);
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
