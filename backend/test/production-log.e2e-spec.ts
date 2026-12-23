import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// fail2ban counts all old failures in the log again when the file is replaced or partly shortened,
// see "Rules for the log file" in deployment-car-repair/README.md
const REPOSITORY = path.join(__dirname, '../..');
const PREPARE_LOG_SCRIPT = path.join(
  REPOSITORY,
  'deployment-car-repair/prepare-log.sh',
);

const read = (file: string) =>
  readFileSync(path.join(REPOSITORY, file), 'utf8');

type Pm2App = {
  out_file: string;
  error_file: string;
  env: { LOG_FILE_PATH: string };
};

/** The app in pm2.config.js, which is CommonJS on the production machine but not inside this repository */
function readPm2App(home: string): Pm2App {
  const module = { exports: {} as { apps: Pm2App[] } };
  vm.runInNewContext(read('deployment-car-repair/pm2.config.js'), {
    module,
    process: { env: { HOME: home } },
  });
  return module.exports.apps[0];
}

describe('production log', () => {
  describe('path', () => {
    const app = readPm2App('/home/pi');

    it('is the same for the output of PM2 and for the app', () => {
      expect(app.error_file).toBe(app.out_file);
      expect(app.env.LOG_FILE_PATH).toBe(app.out_file);
    });

    it('is the one the fail2ban jails read, by polling', () => {
      const jails = read('deployment-car-repair/fail2ban/jail.local')
        .split(/^(?=\[)/m)
        .filter((section) => section.startsWith('[car-repair'));

      expect(jails).toHaveLength(3);
      for (const jail of jails) {
        const logPath = /^logpath\s*=\s*(.+)$/m.exec(jail)?.[1];
        expect(logPath?.replace('%(car-repair/logpath)s', app.out_file)).toBe(
          app.out_file,
        );
        expect(jail).toMatch(/^backend\s*=\s*polling$/m);
      }
      expect(jails[0]).toContain(app.out_file);
    });

    it('is the one the Makefile uses', () => {
      const folders = read('Makefile').match(/~\/apps\/logs\/[\w-]+/g);

      expect(folders).not.toBeNull();
      expect(new Set(folders)).toEqual(
        new Set([path.dirname(app.out_file).replace('/home/pi', '~')]),
      );
    });

    it('is outside the folders that deployments swap', () => {
      expect(app.out_file).not.toMatch(
        /\/apps\/(?:next-|backup-)?car-repair\//,
      );
    });
  });

  describe('prepare-log.sh', () => {
    let home: string;
    let logFile: string;
    let oldLogFile: string;

    const prepareLog = () =>
      execFileSync('sh', [PREPARE_LOG_SCRIPT], {
        env: { ...process.env, HOME: home },
      });

    beforeEach(() => {
      home = mkdtempSync(path.join(tmpdir(), 'production-log-'));
      logFile = readPm2App(home).out_file;
      oldLogFile = path.join(home, 'apps/car-repair/app.log');
      mkdirSync(path.dirname(oldLogFile), { recursive: true });
    });

    afterEach(() => {
      rmSync(home, { recursive: true, force: true });
    });

    it('creates an empty log', () => {
      prepareLog();

      expect(readFileSync(logFile, 'utf8')).toBe('');
      expect(existsSync(`${logFile}.1`)).toBe(false);
    });

    it('takes over the log of the app folder as the rotated log only', () => {
      writeFileSync(oldLogFile, 'old line\n');

      prepareLog();

      expect(readFileSync(logFile, 'utf8')).toBe('');
      expect(readFileSync(`${logFile}.1`, 'utf8')).toBe('old line\n');
    });

    it('leaves existing logs alone', () => {
      prepareLog();
      writeFileSync(logFile, 'line\n');
      writeFileSync(`${logFile}.1`, 'rotated line\n');
      writeFileSync(oldLogFile, 'old line\n');
      const { ino } = statSync(logFile);

      prepareLog();

      expect(statSync(logFile).ino).toBe(ino);
      expect(readFileSync(logFile, 'utf8')).toBe('line\n');
      expect(readFileSync(`${logFile}.1`, 'utf8')).toBe('rotated line\n');
    });
  });
});
