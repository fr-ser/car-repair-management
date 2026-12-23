import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { copyFile, stat, truncate } from 'fs/promises';

import { getRotatedLogPath } from '@/src/app-logs/rotated-log-path';

export const MAX_LOG_BYTES = 1024 * 1024; // 1 MB — the log is rotated above this

/**
 * Keeps the log small: moves its content to `<log>.1` (replacing the older one) and empties the log.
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

    // if the copy fails, the log is left as it is
    await copyFile(logFilePath, getRotatedLogPath(logFilePath));
    await truncate(logFilePath);
    this.logger.log(`Log rotated at ${size} bytes`);
  }
}
