import { Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import morgan from 'morgan';

import type { AuthenticatedUser } from '@/src/auth/auth.dto';
import { hasInvalidCredentials } from '@/src/auth/invalid-credentials';
import { AUTH_JWT_COOKIE_KEY, getConfig } from '@/src/config';

// Lazily set after NestJS initializes so request logs share the same
// format (timestamp, level, context) as all other Nest log lines.
let logger: Logger | null = null;

export function initRequestLogger(nestLogger: Logger) {
  logger = nestLogger;
}

// Non-printable sentinels put in front of a line by the format function below, so the stream
// can log it at warn or error level without a separate log statement.
// They cannot come from a token: morgan escapes control characters in token values.
const WARN_SENTINEL = '\x01';
const ERROR_SENTINEL = '\x02';

const stream = {
  write: (message: string) => {
    const sentinel = message[0];
    const isWarn = sentinel === WARN_SENTINEL;
    const isError = sentinel === ERROR_SENTINEL;
    const text = (isWarn || isError ? message.slice(1) : message).trimEnd();
    if (logger) {
      if (isError) logger.error(text);
      else if (isWarn) logger.warn(text);
      else logger.log(text);
    } else {
      process.stdout.write(text + '\n');
    }
  },
};

// Server errors are logged at error level, so the log view can filter for them.
// Rejected logins, scanners and non-browsers are logged at warn level, everything else at log level.
function levelSentinel(res: Response): string {
  if (res.statusCode >= 500) return ERROR_SENTINEL;
  if (hasInvalidCredentials(res)) return WARN_SENTINEL;
  const type = res.locals['requestType'] as string | undefined;
  if (type === 'non-browser' || type === 'scanner') return WARN_SENTINEL;
  return '';
}

function requestTag(res: Response): string {
  const type = res.locals['requestType'] as string | undefined;
  if (type === 'non-browser') return '[non-browser]';
  if (type === 'scanner') return '[scanner]    ';
  if (type === 'static') return '[static]     ';
  if (type === 'spa') return '[spa]        ';
  if (type === 'api') return '[api]        ';
  if (type === 'https-redirect') return '[redirect]   ';
  if (type === 'acme-challenge') return '[acme]       ';
  return '             ';
}

// Every request gets exactly one tag. Max width: '[non-browser]' = 13 chars.
morgan.token('req-tags', (_req: Request, res: Response) => requestTag(res));

morgan.token('res-size', (_req: Request, res: Response) => {
  const bytes = parseInt(res.getHeader('content-length') as string, 10);
  if (isNaN(bytes)) return '-';
  if (bytes < 1024) return `${bytes}b`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}kb`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}mb`;
});

/**
 * The signed-in user, `invalid-credentials` if a username and password were rejected (a failed sign-in or
 * wrong Basic auth), `invalid-token` if a rejected request sent a login cookie (e.g. an expired one), or `-`.
 * fail2ban blocks IP addresses after too many `invalid-credentials` lines, so a change of the request line
 * needs the same change in `deployment-car-repair/fail2ban/filter.d/car-repair.conf`.
 * Morgan logs when the response finishes, so the auth guard has set `request.user` by then.
 * Only API requests are authenticated: pages and static files are logged with `-`.
 */
export function getRequestUser(req: Request, res: Response): string {
  const user = req.user as AuthenticatedUser | undefined;
  if (user) return user.userName;
  if (hasInvalidCredentials(res)) return 'invalid-credentials';
  const sentToken =
    (req.cookies as Record<string, string> | undefined)?.[
      AUTH_JWT_COOKIE_KEY
    ] !== undefined;
  if (res.statusCode === 401 && sentToken) return 'invalid-token';
  return '-';
}
morgan.token('user', getRequestUser);

// Example log lines (tags padded to 13 chars; asset requests skipped unless LOG_ASSET_REQUESTS=true):
// [Nest] 19607  - …    WARN [HTTP] [scanner]     ::1 localhost - GET /.env - status:401 …
// [Nest] 19607  - …    WARN [HTTP] [non-browser] ::1 localhost - GET /api/orders - status:401 …
// [Nest] 19607  - …   ERROR [HTTP] [api]         ::1 localhost user GET /api/orders - status:500 …
// [Nest] 19607  - …     LOG [HTTP] [api]         ::1 localhost user GET /api/orders - status:200 …
// [Nest] 19607  - …    WARN [HTTP] [api]         ::1 localhost invalid-credentials POST /api/auth/sign-in - status:401 …
// [Nest] 19607  - …     LOG [HTTP] [api]         ::1 localhost invalid-token GET /api/orders - status:401 …
// [Nest] 19607  - …     LOG [HTTP] [spa]         ::1 localhost - GET / - status:200 …
// [Nest] 19607  - …     LOG [HTTP] [redirect]    ::1 example.com - GET /orders - status:301 …
// [Nest] 19607  - …     LOG [HTTP] [static]      ::1 localhost - GET /assets/index-abc.js - status:200 …
const formatLine = morgan.compile<Request, Response>(
  ':req-tags:remote-addr :req[Host] :user :method :url - status::status size::res-size time::response-time[0]ms',
);

export const requestLogger = morgan<Request, Response>(
  (tokens, req, res) => levelSentinel(res) + formatLine(tokens, req, res),
  {
    stream,
    // eslint-disable-next-line  @typescript-eslint/no-unused-vars
    skip: function shouldLoggerSkip(req: Request, _: Response): boolean {
      if (getConfig().DISABLE_REQUEST_LOGGING) return true;
      else if (req.originalUrl.startsWith('/api/health')) return true;
      else if (
        req.originalUrl.startsWith('/assets') &&
        !getConfig().LOG_ASSET_REQUESTS
      )
        return true;
      else return false;
    },
  },
);
