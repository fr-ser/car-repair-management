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

import { LogRotationService, MAX_LOG_BYTES } from './log-rotation.service';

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
});
