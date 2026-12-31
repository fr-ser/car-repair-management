import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { blockNonBrowserMiddleware } from './block-scanners.middleware';

const BASIC = (userName: string, password: string) =>
  `Basic ${Buffer.from(`${userName}:${password}`).toString('base64')}`;

const config = vi.hoisted(() => ({
  BLOCK_NON_BROWSERS: true,
  DIAGNOSTICS_USERNAME: 'diagnostics',
  DIAGNOSTICS_PASSWORD: 'secret:with-colon',
  MCP_PUBLIC_URL: undefined as string | undefined,
}));
vi.mock('@/src/config', () => ({ getConfig: () => config }));

describe('blockNonBrowserMiddleware', () => {
  let res: Response;
  let status: ReturnType<typeof vi.fn>;
  let next: NextFunction;

  beforeEach(() => {
    status = vi.fn().mockReturnThis();
    res = { locals: {}, status, end: vi.fn() } as unknown as Response;
    next = vi.fn();
    config.MCP_PUBLIC_URL = 'https://example.com';
  });

  const run = (headers: Record<string, string>, path = '/api/clients') =>
    blockNonBrowserMiddleware({ headers, path } as Request, res, next);

  it('lets browsers through', () => {
    run({ 'accept-language': 'de' });
    expect(next).toHaveBeenCalled();
  });

  it('blocks requests that do not look like a browser', () => {
    run({});
    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('lets requests with Basic auth of the diagnostics user through', () => {
    run({ authorization: BASIC('diagnostics', 'secret:with-colon') });
    expect(next).toHaveBeenCalled();
  });

  it('blocks requests with a wrong password', () => {
    run({ authorization: BASIC('diagnostics', 'wrong') });
    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  const assistantPaths = [
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/api/mcp',
    '/.well-known/oauth-authorization-server',
    '/api/oauth/register',
    '/api/oauth/token',
    '/api/mcp',
    '/api/mcp/document-pdf',
  ];

  it.each(assistantPaths)('lets AI assistants through to %s', (path) => {
    run({}, path);
    expect(next).toHaveBeenCalled();
    expect(res.locals).toEqual({});
  });

  it.each(assistantPaths)('blocks %s while MCP is off', (path) => {
    config.MCP_PUBLIC_URL = undefined;
    run({}, path);
    expect(status).toHaveBeenCalledWith(401);
  });

  it.each(['/api/oauth/authorization', '/api/mcp/other', '/x/api/mcp'])(
    'blocks non-browsers on %s',
    (path) => {
      run({}, path);
      expect(status).toHaveBeenCalledWith(401);
    },
  );
});
