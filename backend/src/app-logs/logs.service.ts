import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'fs/promises';

// Nest colors its log output, which ends up in the log file as ANSI escape codes
// eslint-disable-next-line no-control-regex
const ANSI_ESCAPE_PATTERN = /\x1b\[[0-9;]*m/g;

export type LogFilter = {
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

  const isMatch = lines.map(
    (line) => (!grep || grep.test(line)) && (!exclude || !exclude.test(line)),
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

@Injectable()
export class LogsService {
  constructor(private configService: ConfigService) {}

  async getLogs(filter: LogFilter): Promise<string> {
    const logFilePath = this.configService.getOrThrow<string>('LOG_FILE_PATH');

    let content: string;
    try {
      content = await readFile(logFilePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
      throw error;
    }

    const lines = content.replace(ANSI_ESCAPE_PATTERN, '').split('\n');
    if (lines.at(-1) === '') lines.pop();

    const filtered = filterLogLines(lines, filter);
    return filtered.length ? filtered.join('\n') + '\n' : '';
  }
}
