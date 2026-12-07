import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { blockNonBrowserMiddleware } from './block-scanners.middleware';

const TOKEN = 'a-read-only-api-token-of-at-least-32-chars';

vi.mock('@/src/config', () => ({
  getConfig: () => ({ BLOCK_NON_BROWSERS: true, READONLY_API_TOKEN: TOKEN }),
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

  it('lets requests with the API token through', () => {
    run({ authorization: `Bearer ${TOKEN}` });
    expect(next).toHaveBeenCalled();
  });

  it('blocks requests with a wrong API token', () => {
    run({ authorization: `Bearer ${TOKEN}x` });
    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
