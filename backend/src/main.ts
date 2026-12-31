import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { readFileSync } from 'node:fs';
import { Server } from 'node:http';
import { createServer } from 'node:https';

import { configureApp, createExpressServer } from './app-setup';
import { AppModule } from './app.module';
import { AppLogger } from './common/app-logger';
import { initRequestLogger } from './common/middleware/request-logger';
import { registerProcessErrorHandlers } from './common/process-error-handlers';
import { registerShutdown } from './common/shutdown';
import { getConfig } from './config';
import { warmUpPdf } from './documents/warm-up-pdf';

// set before anything can log, so every line (also of a failed start) has the prefix with the level
const appLogger = new AppLogger();
Logger.overrideLogger(appLogger);
registerProcessErrorHandlers();

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const server = createExpressServer();

  const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
    logger: appLogger,
  });

  initRequestLogger(new Logger('HTTP'));

  configureApp(app);

  const configService = app.get(ConfigService);
  await app.listen(configService.getOrThrow<number>('PORT'));
  logger.log(`Server is running on: ${await app.getUrl()}`);

  const servers: Server[] = [app.getHttpServer()];

  // HTTPS runs next to plain HTTP on the same Express app, so the app stays reachable by IP address over HTTP
  const config = getConfig();
  if (config.USE_HTTPS) {
    // the certificate is read once: the certbot deploy hook restarts the app after a renewal
    const httpsServer = createServer(
      {
        key: readFileSync(config.HTTPS_KEY_PATH),
        cert: readFileSync(config.HTTPS_CERT_PATH),
      },
      server,
    ).listen(config.HTTPS_PORT, () => {
      logger.log(`HTTPS server is running on port ${config.HTTPS_PORT}`);
    });
    servers.push(httpsServer);
  }

  registerShutdown(servers, () => app.close());

  // last, as it blocks the app for some seconds on the production machine
  await warmUpPdf();
}

bootstrap().catch((err) => {
  new Logger('Bootstrap').fatal('Failed to bootstrap application', err);
  process.exit(1);
});
