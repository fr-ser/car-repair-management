import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { blockNonBrowserMiddleware } from './block-scanners.middleware';

const BASIC = (userName: string, password: string) =>
  `Basic ${Buffer.from(`${userName}:${password}`).toString('base64')}`;

vi.mock('@/src/config', () => ({
  getConfig: () => ({
    BLOCK_NON_BROWSERS: true,
    READONLY_USERNAME: 'reader',
    READONLY_PASSWORD: 'secret:with-colon',
  }),
}));

describe('blockNonBrowserMiddleware', () => {
  let res: Response;
  let status: ReturnType<typeof vi.fn>;
  let next: NextFunction;

  beforeEach(() => {
    status = vi.fn().mockReturnThis();
    res = { locals: {}, status, end: vi.fn() } as unknown as Response;
    next = vi.fn();
  });

  const run = (headers: Record<string, string>) =>
    blockNonBrowserMiddleware({ headers } as Request, res, next);

  it('lets browsers through', () => {
    run({ 'accept-language': 'de' });
    expect(next).toHaveBeenCalled();
  });

  it('blocks requests that do not look like a browser', () => {
    run({});
    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('lets requests with Basic auth of the read-only user through', () => {
    run({ authorization: BASIC('reader', 'secret:with-colon') });
    expect(next).toHaveBeenCalled();
  });

  it('blocks requests with a wrong password', () => {
    run({ authorization: BASIC('reader', 'wrong') });
    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
