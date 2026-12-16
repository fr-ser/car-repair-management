import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express from 'express';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';

import { configureApp } from './app-setup';
import { AppModule } from './app.module';
import { AppLogger } from './common/app-logger';
import {
  blockNonBrowserMiddleware,
  blockScannersMiddleware,
} from './common/middleware/block-scanners.middleware';
import {
  ACME_CHALLENGE_PATH,
  acmeChallengeMiddleware,
  httpsRedirectMiddleware,
} from './common/middleware/https.middleware';
import {
  initRequestLogger,
  requestLogger,
} from './common/middleware/request-logger';
import { registerProcessErrorHandlers } from './common/process-error-handlers';
import { getConfig } from './config';

// set before anything can log, so every line (also of a failed start) has the prefix with the level
const appLogger = new AppLogger();
Logger.overrideLogger(appLogger);
registerProcessErrorHandlers();

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  // we create a manual express server and register the request logger
  // as otherwise the static file server logs are not present
  const server = express();
  server.use(requestLogger);
  // before the HTTPS redirect and the browser check: Let's Encrypt validates over plain HTTP
  server.use(ACME_CHALLENGE_PATH, acmeChallengeMiddleware);
  server.use(httpsRedirectMiddleware);
  server.use(blockNonBrowserMiddleware);
  server.use(blockScannersMiddleware);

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

  const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    logger: appLogger,
  });

  initRequestLogger(new Logger('HTTP'));

  configureApp(app);

  const configService = app.get(ConfigService);
  await app.listen(configService.getOrThrow<number>('PORT'));
  logger.log(`Server is running on: ${await app.getUrl()}`);

  // HTTPS runs next to plain HTTP on the same Express app, so the app stays reachable by IP address over HTTP
  const config = getConfig();
  if (config.USE_HTTPS) {
    // the certificate is read once: the certbot deploy hook restarts the app after a renewal
    createServer(
      {
        key: readFileSync(config.HTTPS_KEY_PATH),
        cert: readFileSync(config.HTTPS_CERT_PATH),
      },
      server,
    ).listen(config.HTTPS_PORT, () => {
      logger.log(`HTTPS server is running on port ${config.HTTPS_PORT}`);
    });
  }
}

bootstrap().catch((err) => {
  new Logger('Bootstrap').fatal('Failed to bootstrap application', err);
  process.exit(1);
});
