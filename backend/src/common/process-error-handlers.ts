import { Logger } from '@nestjs/common';

/**
 * Logs errors that would otherwise crash the process with Node's own output, which has no prefix
 * and therefore no level for the log view (`/api/logs?level=error`).
 * The process still exits afterwards, as it would without these handlers, so pm2 restarts it.
 */
export function registerProcessErrorHandlers(logger = new Logger('Process')) {
  const crash = (message: string) => (error: unknown) => {
    // the error as a message, so its stack and causes are printed (every line prefixed by AppLogger)
    logger.fatal(message, error);
    process.exit(1);
  };
  process.on('uncaughtException', crash('Uncaught exception'));
  process.on('unhandledRejection', crash('Unhandled promise rejection'));
}
