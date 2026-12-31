import type { NextFunction, Request, Response } from 'express';

import { getBasicCredentials, isDiagnosticsUser } from '@/src/auth/basic-auth';
import { getConfig } from '@/src/config';

function isBrowserRequest(req: Request): boolean {
  // Sec-Fetch-Dest is the most reliable signal, but some networks/routers strip Sec-* headers
  if (req.headers['sec-fetch-dest']) return true;
  // Fallback: real browsers always send Accept-Language; automated scanners typically don't
  if (req.headers['accept-language']) return true;
  return false;
}

/** Tools that send the diagnostics user's Basic auth are let through; the auth guard decides which routes accept it */
function hasDiagnosticsBasicAuth(req: Request): boolean {
  const { DIAGNOSTICS_USERNAME, DIAGNOSTICS_PASSWORD } = getConfig();
  return isDiagnosticsUser(
    getBasicCredentials(req),
    DIAGNOSTICS_USERNAME,
    DIAGNOSTICS_PASSWORD,
  );
}

// what the servers of AI assistants call; the OAuth login itself is a page in the user's browser.
// The link to a PDF is for the user, but an assistant may download the file itself
const ASSISTANT_PATHS =
  /^\/(\.well-known\/oauth-[a-z-]+(\/api\/mcp)?|api\/mcp(\/document-pdf)?|api\/oauth\/(register|token))\/?$/;

/** AI assistants send no browser headers; their endpoints check the access themselves */
function isAssistantRequest(req: Request): boolean {
  return !!getConfig().MCP_PUBLIC_URL && ASSISTANT_PATHS.test(req.path);
}

/**
 * Tags requests without browser headers `[non-browser]` in the request log and, with `BLOCK_NON_BROWSERS`, rejects them;
 * the fail2ban jail `car-repair-non-browser` counts those rejected without credentials.
 */
export function blockNonBrowserMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (
    !isBrowserRequest(req) &&
    !hasDiagnosticsBasicAuth(req) &&
    !isAssistantRequest(req)
  ) {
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

/**
 * Rejects requests for paths of known attacks and tags them `[scanner]` in the request log,
 * which the fail2ban jail `car-repair-scanner` counts (see "fail2ban" in deployment-car-repair/README.md).
 */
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
