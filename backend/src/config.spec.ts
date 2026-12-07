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

  it('rejects a short read-only API token', () => {
    expect(() => validate({ ...env, READONLY_API_TOKEN: 'too-short' })).toThrow(
      'READONLY_API_TOKEN',
    );
  });
});
