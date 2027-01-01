import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'fs/promises';

import { getOldErrorsPath, getRotatedLogPath } from './log-paths';

// Nest colors its log output, which ends up in the log file as ANSI escape codes
// eslint-disable-next-line no-control-regex
const ANSI_ESCAPE_PATTERN = /\x1b\[[0-9;]*m/g;

// Nest's log levels, least severe first
export const LOG_LEVELS = [
  'verbose',
  'debug',
  'log',
  'warn',
  'error',
  'fatal',
] as const;
export type LogLevelFilter = (typeof LOG_LEVELS)[number];

// The level in a line of Nest's console logger, e.g. "[Nest] 123  - 2024-06-30T14:23:45.678+02:00   ERROR [Context] message"
const LOG_LINE_LEVEL_PATTERN =
  /^\[Nest\] \d+ +- (?:.*? )?(VERBOSE|DEBUG|LOG|WARN|ERROR|FATAL) /;

function hasLevel(line: string, minLevel: LogLevelFilter): boolean {
  const level = LOG_LINE_LEVEL_PATTERN.exec(line)?.[1];
  if (!level) return false;
  return (
    LOG_LEVELS.indexOf(level.toLowerCase() as LogLevelFilter) >=
    LOG_LEVELS.indexOf(minLevel)
  );
}

export type LogFilter = {
  level?: LogLevelFilter;
  grep?: string;
  exclude?: string;
  ignoreCase?: boolean;
  context?: number;
  tail?: number;
};

function toRegExp(pattern: string, ignoreCase: boolean, param: string) {
  try {
    return new RegExp(pattern, ignoreCase ? 'i' : '');
  } catch {
    throw new BadRequestException(`Invalid regular expression in '${param}'`);
  }
}

export function filterLogLines(lines: string[], filter: LogFilter): string[] {
  const ignoreCase = filter.ignoreCase ?? false;
  const grep = filter.grep ? toRegExp(filter.grep, ignoreCase, 'grep') : null;
  const exclude = filter.exclude
    ? toRegExp(filter.exclude, ignoreCase, 'exclude')
    : null;
  const context = filter.context ?? 0;

  const level = filter.level;

  // Lines without Nest's prefix (e.g. a crash of the process) have no level, so a level filter drops them
  const isMatch = lines.map(
    (line) =>
      (!level || hasLevel(line, level)) &&
      (!grep || grep.test(line)) &&
      (!exclude || !exclude.test(line)),
  );

  // Context lines are kept even if they match `exclude`, like `grep -v` combined with `-C`
  const keep = new Array<boolean>(lines.length).fill(false);
  isMatch.forEach((matched, index) => {
    if (!matched) return;
    const end = Math.min(lines.length - 1, index + context);
    for (let i = Math.max(0, index - context); i <= end; i++) keep[i] = true;
  });

  const kept = lines.filter((_, index) => keep[index]);
  return filter.tail ? kept.slice(-filter.tail) : kept;
}

/** The lines of a log file without color codes; none if the file does not exist */
export async function readLogLines(path: string): Promise<string[]> {
  let content: string;
  try {
    content = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const lines = content.replace(ANSI_ESCAPE_PATTERN, '').split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

@Injectable()
export class LogsService {
  constructor(private configService: ConfigService) {}

  async getLogs(filter: LogFilter): Promise<string> {
    const lines = await this.getLines(filter);
    return lines.length ? lines.join('\n') + '\n' : '';
  }

  async getLines(filter: LogFilter): Promise<string[]> {
    const logFilePath = this.configService.getOrThrow<string>('LOG_FILE_PATH');

    // Oldest first. No line is in two of the files, so together they are the whole log.
    const lines = [
      ...(await readLogLines(getOldErrorsPath(logFilePath))),
      ...(await readLogLines(getRotatedLogPath(logFilePath))),
      ...(await readLogLines(logFilePath)),
    ];

    return filterLogLines(lines, filter);
  }
}
