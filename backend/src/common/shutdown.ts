import { Logger } from '@nestjs/common';
import { Server } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';

/** In milliseconds; `kill_timeout` in `pm2.config.js` must be longer, as PM2 kills the app after it. */
export const SHUTDOWN_TIMEOUT = 10_000;

/**
 * Finishes the running requests and closes the database when PM2 (e.g. for a deployment) or the terminal stops the app.
 * Without this, Node.js exits at once, also in the middle of a write.
 *
 * `enableShutdownHooks` of Nest is not enough: it has no time limit, so an unused connection of a browser blocks it,
 * and it does not know the HTTPS server, which `main.ts` starts next to Nest.
 */
export function registerShutdown(
  servers: Server[],
  close: () => Promise<void>,
  timeout = SHUTDOWN_TIMEOUT,
) {
  const logger = new Logger('Shutdown');
  let isStopping = false;

  async function shutDown(signal: NodeJS.Signals) {
    if (isStopping) return;
    isStopping = true;
    logger.log(`Stopping after ${signal}`);

    const closed = Promise.all(
      servers.map((server) => new Promise((done) => server.close(done))),
    );
    // server.close() closes only the connections that are idle at that moment, not those that become idle later
    setInterval(
      () => servers.forEach((server) => server.closeIdleConnections()),
      100,
    );
    const result = await Promise.race([closed, wait(timeout, 'timeout')]);
    if (result === 'timeout') {
      // unfinished requests, or connections that a browser opened without sending a request
      logger.warn('Stopping with open connections');
      servers.forEach((server) => server.closeAllConnections());
    }

    try {
      await close();
    } catch (error) {
      logger.error('Closing the app failed', error);
    }
    process.exit(0);
  }

  process.on('SIGINT', (signal) => void shutDown(signal));
  process.on('SIGTERM', (signal) => void shutDown(signal));
}
