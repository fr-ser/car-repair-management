import { INestApplication, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import express from 'express';

import {
  blockNonBrowserMiddleware,
  blockScannersMiddleware,
} from './common/middleware/block-scanners.middleware';
import {
  ACME_CHALLENGE_PATH,
  acmeChallengeMiddleware,
  httpsRedirectMiddleware,
} from './common/middleware/https.middleware';
import { requestLogger } from './common/middleware/request-logger';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';
import { GLOBAL_API_PREFIX } from './config';
import { OAUTH_WELL_KNOWN_PATH } from './oauth/oauth.constants';

/**
 * The Express server that NestJS runs on in production (main.ts), with the middleware that runs before Nest's.
 * It is created by hand so that the request logger also logs the static files.
 */
export function createExpressServer(): express.Express {
  const server = express();
  server.use(requestLogger);
  // before the HTTPS redirect and the browser check: Let's Encrypt validates over plain HTTP
  server.use(ACME_CHALLENGE_PATH, acmeChallengeMiddleware);
  server.use(httpsRedirectMiddleware);
  // scanners first, so that their requests are tagged `[scanner]` also without browser headers,
  // which the fail2ban jail car-repair-scanner counts (see deployment-car-repair/fail2ban/)
  server.use(blockScannersMiddleware);
  server.use(blockNonBrowserMiddleware);

  // Hashed asset files (e.g. /assets/index-abc123.js) are safe to cache indefinitely
  // because Vite changes the hash whenever the content changes.
  // All other non-API paths (including index.html) must be revalidated on every request
  // so the browser always picks up the latest entry point with updated asset references.
  server.use((req, res, next) => {
    if (req.path.startsWith('/assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (!req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
    // Only set a type if the crawler middlewares haven't already claimed this request.
    if (!res.locals['requestType']) {
      if (req.path.startsWith('/assets/')) res.locals['requestType'] = 'static';
      else if (req.path.startsWith('/api/')) res.locals['requestType'] = 'api';
      else res.locals['requestType'] = 'spa';
    }
    next();
  });
  return server;
}

/** Setup shared by the production server (main.ts) and the e2e tests, so both behave the same */
export function configureApp(app: INestApplication) {
  app.use(cookieParser());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strips properties not in DTO
      forbidNonWhitelisted: true, // throws error for unknown props
      transform: true, // auto-transforms payloads to DTO class
      transformOptions: {
        enableImplicitConversion: true, // allows type coercion
      },
    }),
  );

  app.useGlobalFilters(
    new PrismaExceptionFilter(app.get(HttpAdapterHost).httpAdapter),
  );

  app.setGlobalPrefix(GLOBAL_API_PREFIX, {
    // OAuth clients look for these at the root of the host
    exclude: [`${OAUTH_WELL_KNOWN_PATH}{*path}`],
  });
}
