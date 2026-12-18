import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import { isIP } from 'node:net';
import { resolve } from 'node:path';
import { cwd } from 'node:process';

import { getConfig } from '@/src/config';

export const ACME_CHALLENGE_PATH = '/.well-known/acme-challenge';

let acmeChallengeFiles: express.Handler | undefined;

/**
 * Serves the files certbot writes into `<STATIC_FILE_ROOT>/.well-known/acme-challenge/` (webroot mode).
 * Let's Encrypt fetches them over plain HTTP without a browser's headers, so this runs before the
 * HTTPS redirect and the browser check. It is also needed before HTTPS is enabled, for the first certificate.
 */
export function acmeChallengeMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  acmeChallengeFiles ??= express.static(
    resolve(cwd(), getConfig().STATIC_FILE_ROOT, `.${ACME_CHALLENGE_PATH}`),
    // dotfiles: the path contains `.well-known`, and the files are only certbot's tokens
    { dotfiles: 'allow', fallthrough: false, index: false },
  );
  res.locals['requestType'] = 'acme-challenge';
  acmeChallengeFiles(req, res, next);
}

/** Express returns IPv6 hosts in brackets, e.g. `[::1]` */
function isIpAddress(hostname: string): boolean {
  return isIP(hostname.replace(/^\[(.*)\]$/, '$1')) !== 0;
}

/**
 * With USE_HTTPS, redirects plain HTTP requests for a host name (the domain of the certificate) to HTTPS,
 * so the login is never sent unencrypted over the internet.
 * It redirects to HTTPS_PUBLIC_PORT, the port the router forwards to HTTPS_PORT (default 443).
 * Requests to an IP address stay on plain HTTP, because the certificate does not cover the IP address:
 * the app can still be opened in the local network by IP, also when the domain or certificate is broken.
 * Requests without a Host header (sent only by scanners, never by browsers) have no host to redirect to,
 * so they go on to the browser and scanner checks.
 */
export function httpsRedirectMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const { USE_HTTPS, HTTPS_PUBLIC_PORT } = getConfig();
  if (!USE_HTTPS || req.secure || !req.hostname || isIpAddress(req.hostname)) {
    next();
    return;
  }
  const portSuffix = HTTPS_PUBLIC_PORT === 443 ? '' : `:${HTTPS_PUBLIC_PORT}`;
  res.locals['requestType'] = 'https-redirect';
  res.redirect(301, `https://${req.hostname}${portSuffix}${req.originalUrl}`);
}
