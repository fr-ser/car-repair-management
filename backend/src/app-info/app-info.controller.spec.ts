import { describe, expect, it } from 'vitest';

import { AppInfoController } from './app-info.controller';

const appInfo = (env: Record<string, string>) =>
  new AppInfoController({
    get: (name: string) => env[name],
  } as never).getAppInfo();

describe('AppInfoController', () => {
  it('returns the public URL without a trailing slash', () => {
    expect(appInfo({ PUBLIC_URL: 'https://example.com/' })).toEqual({
      publicUrl: 'https://example.com',
      mcpUrl: null,
    });
  });

  it.each(['https://example.com', 'https://example.com/'])(
    'returns the address for AI assistants with MCP_PUBLIC_URL %s',
    (url) => {
      expect(appInfo({ MCP_PUBLIC_URL: url })).toEqual({
        publicUrl: null,
        mcpUrl: 'https://example.com/api/mcp',
      });
    },
  );

  it('returns null for what is not configured', () => {
    expect(appInfo({})).toEqual({ publicUrl: null, mcpUrl: null });
  });
});
