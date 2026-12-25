import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { copyFile, stat, truncate, writeFile } from 'fs/promises';

import { getOldErrorsPath, getRotatedLogPath } from '@/src/app-logs/log-paths';
import { filterLogLines, readLogLines } from '@/src/app-logs/logs.service';

export const MAX_LOG_BYTES = 1024 * 1024; // 1 MB — the log is rotated above this
export const MAX_OLD_ERRORS_BYTES = 1024 * 1024; // 1 MB — the oldest errors are dropped above this

/**
 * Keeps the log small: moves its content to `<log>.1` (replacing the older one) and empties the log.
 * The errors of the replaced `<log>.1` move to `<log>.errors`, so they are kept for much longer than the rest.
 *
 * fail2ban watches the log and counts every line again, however old, once the file is replaced or shortened
 * to a part of its content. That banned users for failed logins of several days. So the file stays the same
 * and is only ever emptied. PM2 keeps it open and appends, so it continues at the start of the empty file;
 * lines written between the copy and the truncation are lost.
 */
@Injectable()
export class LogRotationService {
  private readonly logger = new Logger(LogRotationService.name);

  constructor(private configService: ConfigService) {}

  async run(): Promise<void> {
    const logFilePath = this.configService.getOrThrow<string>('LOG_FILE_PATH');

    const { size } = await stat(logFilePath);
    if (size <= MAX_LOG_BYTES) {
      this.logger.log(`Log file is ${size} bytes — no rotation needed`);
      return;
    }

    await this.keepOldErrors(logFilePath);
    // if the copy fails, the log is left as it is
    await copyFile(logFilePath, getRotatedLogPath(logFilePath));
    await truncate(logFilePath);
    this.logger.log(`Log rotated at ${size} bytes`);
  }

  private async keepOldErrors(logFilePath: string): Promise<void> {
    const errors = filterLogLines(
      await readLogLines(getRotatedLogPath(logFilePath)),
      { level: 'error' },
    );
    if (!errors.length) return;

    const oldErrorsPath = getOldErrorsPath(logFilePath);
    const lines = [...(await readLogLines(oldErrorsPath)), ...errors];

    // keep the newest lines that fit
    let start = lines.length;
    let bytes = 0;
    while (start > 0) {
      bytes += Buffer.byteLength(lines[start - 1]) + 1;
      if (bytes > MAX_OLD_ERRORS_BYTES) break;
      start--;
    }
    await writeFile(oldErrorsPath, lines.slice(start).join('\n') + '\n');
  }
}
