import { describe, expect, it } from 'vitest';

import { AppInfoController } from './app-info.controller';

const controller = (publicUrl: string | undefined) =>
  new AppInfoController({ get: () => publicUrl } as never);

describe('AppInfoController', () => {
  it('returns the public URL without a trailing slash', () => {
    expect(controller('https://example.com/').getAppInfo()).toEqual({
      publicUrl: 'https://example.com',
    });
  });

  it('returns null without PUBLIC_URL', () => {
    expect(controller(undefined).getAppInfo()).toEqual({ publicUrl: null });
  });
});
