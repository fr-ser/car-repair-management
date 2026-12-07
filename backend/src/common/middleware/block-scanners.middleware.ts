import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { getBasicCredentials, isReadOnlyUser } from '@/src/auth/basic-auth';
import { getConfig } from '@/src/config';

function isBrowserRequest(req: Request): boolean {
  // Sec-Fetch-Dest is the most reliable signal, but some networks/routers strip Sec-* headers
  if (req.headers['sec-fetch-dest']) return true;
  // Fallback: real browsers always send Accept-Language; automated scanners typically don't
  if (req.headers['accept-language']) return true;
  return false;
}

/** Tools that send the read-only user's Basic auth are let through; the auth guard decides which routes accept it */
function hasReadOnlyBasicAuth(req: Request): boolean {
  const { READONLY_USERNAME, READONLY_PASSWORD } = getConfig();
  return isReadOnlyUser(
    getBasicCredentials(req),
    READONLY_USERNAME,
    READONLY_PASSWORD,
  );
}

export function blockNonBrowserMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!isBrowserRequest(req) && !hasReadOnlyBasicAuth(req)) {
    res.locals['requestType'] = 'non-browser';
    if (getConfig().BLOCK_NON_BROWSERS) {
      res.status(401).end();
      return;
    }
  }
  next();
}

const BLOCKED_PATTERNS = [
  /\.php(\?.*)?$/i,
  /\.asp(x)?(\?.*)?$/i,
  /\.db(\?.*)?$/i,
  /wp-admin/i,
  /wp-login/i,
  /\.env(\b|$)/i,
  /xmlrpc\.xml/i, // cspell:disable-line
  /phpmyadmin/i, // cspell:disable-line
];

export function blockScannersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (BLOCKED_PATTERNS.some((p) => p.test(req.path))) {
    res.locals['requestType'] = 'scanner';
    res.status(401).end();
    return;
  }
  next();
}

@Injectable()
export class BlockScannersMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    blockScannersMiddleware(req, res, next);
  }
}
