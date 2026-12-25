import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  LogRotationService,
  MAX_LOG_BYTES,
  MAX_OLD_ERRORS_BYTES,
} from './log-rotation.service';

describe('LogRotationService', () => {
  const largeLog = 'old line\n'.repeat(Math.ceil(MAX_LOG_BYTES / 9) + 1);
  let folder: string;
  let logFile: string;
  let service: LogRotationService;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'log-rotation-'));
    logFile = join(folder, 'app.log');
    service = new LogRotationService({ getOrThrow: () => logFile } as never);
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('leaves a small log alone', async () => {
    writeFileSync(logFile, 'line\n');

    await service.run();

    expect(readFileSync(logFile, 'utf8')).toBe('line\n');
    expect(existsSync(`${logFile}.1`)).toBe(false);
  });

  // fail2ban counts old failures again if the file is replaced or keeps a part of its old lines
  it('moves the content of a large log to app.log.1 and empties the same file', async () => {
    writeFileSync(`${logFile}.1`, 'even older\n');
    writeFileSync(logFile, largeLog);
    const { ino } = statSync(logFile);

    await service.run();

    expect(statSync(logFile)).toMatchObject({ ino, size: 0 });
    expect(readFileSync(`${logFile}.1`, 'utf8')).toBe(largeLog);

    appendFileSync(logFile, 'new line\n');
    expect(readFileSync(logFile, 'utf8')).toBe('new line\n');
  });

  it('keeps the log if it cannot be copied', async () => {
    writeFileSync(logFile, largeLog);
    mkdirSync(`${logFile}.1`);

    await expect(service.run()).rejects.toThrow();

    expect(readFileSync(logFile, 'utf8')).toBe(largeLog);
  });

  describe('errors of the replaced log', () => {
    const error = (text: string) => `[Nest] 1  - now   ERROR [Test] ${text}`;
    const oldErrors = () => readFileSync(`${logFile}.errors`, 'utf8');

    it('are added to app.log.errors, without the other lines and color codes', async () => {
      writeFileSync(`${logFile}.errors`, `${error('oldest')}\n`);
      writeFileSync(
        `${logFile}.1`,
        [
          '[Nest] 1  - now     LOG [Test] request',
          '\x1b[31m[Nest] 1  - \x1b[39mnow \x1b[31m  ERROR\x1b[39m [Test] boom',
          error('    at someFunction (file.js:1:1)'),
          '[Nest] 1  - now    WARN [Test] scanner',
          '[Nest] 1  - now   FATAL [Test] crash',
          '',
        ].join('\n'),
      );
      writeFileSync(logFile, `${error('still in the log')}\n${largeLog}`);

      await service.run();

      expect(oldErrors()).toBe(
        [
          error('oldest'),
          error('boom'),
          error('    at someFunction (file.js:1:1)'),
          '[Nest] 1  - now   FATAL [Test] crash',
          '',
        ].join('\n'),
      );
    });

    it('stay in app.log.1 while the log is not rotated', async () => {
      writeFileSync(`${logFile}.1`, `${error('boom')}\n`);
      writeFileSync(logFile, 'line\n');

      await service.run();

      expect(existsSync(`${logFile}.errors`)).toBe(false);
    });

    it('push out the oldest ones when app.log.errors gets too large', async () => {
      const line = `${error('old')}\n`;
      writeFileSync(
        `${logFile}.errors`,
        `${error('oldest')}\n` +
          line.repeat(Math.floor(MAX_OLD_ERRORS_BYTES / line.length)),
      );
      writeFileSync(`${logFile}.1`, `${error('newest')}\n`);
      writeFileSync(logFile, largeLog);

      await service.run();

      const kept = oldErrors();
      expect(kept.length).toBeLessThanOrEqual(MAX_OLD_ERRORS_BYTES);
      expect(kept.length).toBeGreaterThan(
        MAX_OLD_ERRORS_BYTES - 2 * line.length,
      );
      expect(kept.startsWith(line)).toBe(true);
      expect(kept.endsWith(`${error('newest')}\n`)).toBe(true);
    });
  });
});
