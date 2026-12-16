import { ConsoleLogger, LogLevel } from '@nestjs/common';

/**
 * The logger of the app: Nest's console output, with a timestamp in German time
 * and the prefix (pid, timestamp, level, context) on every line of a message, stack traces included.
 * That way a filter for a level in the log view (`/api/logs`) also keeps the stack trace.
 */
export class AppLogger extends ConsoleLogger {
  protected getTimestamp(): string {
    // All this to get a iso like timestamp with explicit timezone info in the format "2024-06-30T14:23:45.678+02:00"
    const now = new Date();
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('de-DE', {
        timeZone: 'Europe/Berlin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3,
        hour12: false,
        timeZoneName: 'longOffset',
      })
        .formatToParts(now)
        .map(({ type, value }) => [type, value]),
    );
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}.${p.fractionalSecond}${p.timeZoneName.replace('GMT', '')}`;
  }

  // Nest prints the stack trace on its own, without the prefix: print it as one more message instead
  protected printMessages(
    messages: unknown[],
    context?: string,
    logLevel?: LogLevel,
    writeStreamType?: 'stdout' | 'stderr',
    errorStack?: unknown,
    params?: Record<string, unknown>,
  ): void {
    const withStack =
      typeof errorStack === 'string' && errorStack
        ? [...messages, errorStack]
        : messages;
    super.printMessages(
      withStack,
      context,
      logLevel,
      writeStreamType,
      errorStack,
      params,
    );
  }

  protected printStackTrace(): void {
    // already printed by printMessages
  }

  protected formatMessage(
    logLevel: LogLevel,
    message: unknown,
    pidMessage: string,
    formattedLogLevel: string,
    contextMessage: string,
    timestampDiff: string,
    params?: Record<string, unknown>,
  ): string {
    const prefix = `${this.colorize(pidMessage, logLevel)}${this.getTimestamp()} ${this.colorize(formattedLogLevel, logLevel)} ${contextMessage}`;
    // split strings before coloring them, so every line gets the color of its level
    const lines =
      typeof message === 'string'
        ? message
            .split('\n')
            .map((line) => this.stringifyMessage(line, logLevel))
        : this.stringifyMessage(message, logLevel).split('\n');
    const paramsOutput = params ? ` ${this.stringifyParams(params)}` : '';
    lines[lines.length - 1] += `${paramsOutput}${timestampDiff}`;
    return lines.map((line) => `${prefix}${line}\n`).join('');
  }
}
