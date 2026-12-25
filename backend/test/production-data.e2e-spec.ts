import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// see "Data folder" and "Rules for the log file" in deployment-car-repair/README.md
const REPOSITORY = path.join(__dirname, '../..');

const read = (file: string) =>
  readFileSync(path.join(REPOSITORY, file), 'utf8');

type Pm2App = {
  out_file: string;
  error_file: string;
  env: { CONFIG_PATH: string; DATABASE_URL: string; LOG_FILE_PATH: string };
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

describe('production data', () => {
  describe('paths', () => {
    const app = readPm2App('/home/pi');
    const dataFolder = path.dirname(app.env.CONFIG_PATH);

    it('are all in one folder, which deployments do not swap', () => {
      expect(app.env.DATABASE_URL).toBe(`file:${dataFolder}/production.db`);
      expect(path.dirname(app.out_file)).toBe(`${dataFolder}/logs`);
      expect(dataFolder).not.toMatch(
        /\/apps\/(?:next-|backup-)?car-repair(?:\/|$)/,
      );
    });

    it('are the same for the output of PM2 and for the app', () => {
      expect(app.error_file).toBe(app.out_file);
      expect(app.env.LOG_FILE_PATH).toBe(app.out_file);
    });

    it('are the ones the fail2ban jails read, by polling', () => {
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

    it('are the ones the Makefile in the root uses', () => {
      const paths = read('Makefile').match(/~\/apps\/data\/[\w./-]+/g);

      expect(new Set(paths)).toEqual(
        new Set(
          [
            path.dirname(app.out_file),
            app.out_file,
            `${dataFolder}/production.db`,
            `${dataFolder}/production.copy.db`,
          ].map((file) => file.replace('/home/pi', '~')),
        ),
      );
    });
  });

  // Runs the Makefile of the production machine in a temporary home folder.
  // It is only made for Linux: other systems have different versions of its tools.
  describe.runIf(process.platform === 'linux')('deployment', () => {
    const INIT = 'CREATE TABLE "Thing" ("name" TEXT NOT NULL);';
    const ADD_COLUMN = 'ALTER TABLE "Thing" ADD COLUMN "size" INTEGER;';

    let home: string;
    const inApps = (...parts: string[]) => path.join(home, 'apps', ...parts);
    const inData = (...parts: string[]) => inApps('data/car-repair', ...parts);
    const readApps = (file: string) => readFileSync(inApps(file), 'utf8');

    const run = (command: string, args: string[], cwd: string) =>
      execFileSync(command, args, {
        cwd,
        // no variables of an outer make
        env: { PATH: process.env.PATH, HOME: home },
        encoding: 'utf8',
        stdio: 'pipe',
      });
    const make = (target: string) =>
      run(
        'make',
        [`NODE_BIN=${path.join(home, 'bin')}`, target],
        inApps('deployment-car-repair'),
      );

    /** What `make deploy-upload` puts on the production machine */
    const createInstall = (folder: string, migrations: string[]) => {
      mkdirSync(inApps(folder, 'dist'), { recursive: true });
      writeFileSync(inApps(folder, 'package-lock.json'), '{}');
      cpSync(
        path.join(REPOSITORY, 'backend/scripts/1970-01-01-migrate.js'),
        inApps(folder, 'scripts/1970-01-01-migrate.js'),
      );
      migrations.forEach((sql, index) => {
        const migration = inApps(folder, `prisma/migrations/${index}_test`);
        mkdirSync(migration, { recursive: true });
        writeFileSync(path.join(migration, 'migration.sql'), sql);
      });
    };
    const upload = (commit: string, migrations: string[]) => {
      rmSync(inApps('next-car-repair'), { recursive: true, force: true });
      createInstall('next-car-repair', migrations);
      writeFileSync(
        inApps('next-car-repair/dist/build-info.txt'),
        `commit=${commit}\n`,
      );
      mkdirSync(inData('logs'), { recursive: true });
      writeFileSync(inData('logs/app.log'), '', { flag: 'a' });
    };
    const liveCommit = () => readApps('car-repair/dist/build-info.txt').trim();

    const query = <T>(
      file: string,
      use: (database: Database.Database) => T,
    ) => {
      const database = new Database(file, { fileMustExist: true });
      try {
        return use(database);
      } finally {
        database.close();
      }
    };
    const addThing = (name: string) =>
      query(inData('production.db'), (database) =>
        database.prepare('INSERT INTO "Thing" ("name") VALUES (?)').run(name),
      );
    const things = (file = 'production.db') =>
      query(inData(file), (database) =>
        database.prepare('SELECT "name" FROM "Thing"').pluck().all(),
      );
    const columns = () =>
      query(inData('production.db'), (database) =>
        (database.pragma('table_info("Thing")') as { name: string }[]).map(
          ({ name }) => name,
        ),
      );
    /** The commands that the stub of pm2 got */
    const pm2Commands = () =>
      readFileSync(path.join(home, 'pm2.log'), 'utf8').trim().split('\n');

    // an install from before the data folder, with its data in the app folder
    beforeEach(() => {
      home = mkdtempSync(path.join(tmpdir(), 'production-data-'));
      cpSync(
        path.join(REPOSITORY, 'deployment-car-repair'),
        inApps('deployment-car-repair'),
        { recursive: true },
      );

      mkdirSync(path.join(home, 'bin'));
      for (const name of ['pm2', 'sudo', 'systemctl', 'fail2ban-client']) {
        const stub = path.join(home, 'bin', name);
        writeFileSync(
          stub,
          name === 'pm2'
            ? '#!/bin/sh\necho "$*" >> "$HOME/pm2.log"\n'
            : '#!/bin/sh\n',
        );
        chmodSync(stub, 0o755);
      }
      symlinkSync(process.execPath, path.join(home, 'bin/node'));

      createInstall('car-repair', [INIT]);
      writeFileSync(inApps('car-repair/dist/build-info.txt'), 'commit=first\n');
      mkdirSync(inApps('car-repair/node_modules'));
      symlinkSync(
        path.join(REPOSITORY, 'backend/node_modules/better-sqlite3'),
        inApps('car-repair/node_modules/better-sqlite3'),
      );
      writeFileSync(
        inApps('car-repair/.env'),
        'DATABASE_URL="file:./live.db"\n',
      );
      new Database(inApps('car-repair/live.db')).close();
      run(
        process.execPath,
        ['scripts/1970-01-01-migrate.js', '--db', './live.db'],
        inApps('car-repair'),
      );
      query(inApps('car-repair/live.db'), (database) =>
        database.exec(`INSERT INTO "Thing" ("name") VALUES ('old')`),
      );
    });

    afterEach(() => {
      rmSync(home, { recursive: true, force: true });
    });

    it('moves the data of the app folder on the first upgrade', () => {
      writeFileSync(inApps('car-repair/production.copy.db'), 'copy');
      upload('second', [INIT]);

      make('update');

      expect(liveCommit()).toBe('commit=second');
      expect(things()).toEqual(['old']);
      expect(readApps('data/car-repair/.env')).toBe(
        'DATABASE_URL="file:./live.db"\n',
      );
      expect(readApps('data/car-repair/production.copy.db')).toBe('copy');
      // no second copy that someone could mistake for the live one
      for (const folder of ['car-repair', 'backup-car-repair']) {
        expect(
          readdirSync(inApps(folder)).filter((file) => /\.(env|db)/.test(file)),
        ).toEqual([]);
      }
      expect(readdirSync(inApps('database-backups'))).toHaveLength(1);
      expect(pm2Commands().slice(-3)).toEqual([
        'delete car-repair',
        'start pm2.config.js',
        'save',
      ]);
    });

    // fail2ban counts old failures again if it finds them in the log it watches
    it('takes over the old logs as the rotated log only', () => {
      mkdirSync(inApps('logs/car-repair'), { recursive: true });
      writeFileSync(inApps('logs/car-repair/app.log.1'), 'oldest line\n');
      writeFileSync(inApps('logs/car-repair/app.log'), 'old line\n');
      upload('second', [INIT]);
      const { ino } = statSync(inData('logs/app.log'));

      make('update');

      expect(statSync(inData('logs/app.log'))).toMatchObject({ ino, size: 0 });
      expect(readApps('data/car-repair/logs/app.log.1')).toBe(
        'oldest line\nold line\n',
      );

      writeFileSync(inData('logs/app.log'), 'new line\n');
      writeFileSync(inData('logs/app.log.1'), 'rotated line\n');
      upload('third', [INIT]);
      make('update');

      expect(statSync(inData('logs/app.log')).ino).toBe(ino);
      expect(readApps('data/car-repair/logs/app.log')).toBe('new line\n');
      expect(readApps('data/car-repair/logs/app.log.1')).toBe('rotated line\n');
    });

    it('keeps the database and its new data without migrations, also on a revert', () => {
      upload('second', [INIT]);
      make('update');
      const { ino } = statSync(inData('production.db'));
      upload('third', [INIT]);

      make('update');
      expect(liveCommit()).toBe('commit=third');
      addThing('new');
      writeFileSync(inData('.env'), 'CHANGED=true\n');
      make('revert');

      expect(liveCommit()).toBe('commit=second');
      expect(statSync(inData('production.db')).ino).toBe(ino);
      expect(things()).toEqual(['old', 'new']);
      expect(readApps('data/car-repair/.env')).toBe('CHANGED=true\n');
      expect(
        readdirSync(inData()).filter((file) => file.endsWith('.db')),
      ).toEqual(['production.db']);
    });

    it('brings back the database from before the migrations on a revert', () => {
      upload('second', [INIT, ADD_COLUMN]);

      make('update');
      expect(columns()).toEqual(['name', 'size']);
      expect(things()).toEqual(['old']);
      addThing('new');
      // of a write that was interrupted when the app was stopped
      writeFileSync(inData('production.db-journal'), 'journal');
      make('revert');

      expect(liveCommit()).toBe('commit=first');
      expect(columns()).toEqual(['name']);
      expect(things()).toEqual(['old']);
      expect(existsSync(inData('production.db-journal'))).toBe(false);
      expect(readApps('data/car-repair/reverted-production.db-journal')).toBe(
        'journal',
      );
      rmSync(inData('reverted-production.db-journal'));
      expect(things('reverted-production.db')).toEqual(['old', 'new']);
    });

    it('does not bring back a database from before an earlier upgrade', () => {
      upload('second', [INIT, ADD_COLUMN]);
      make('update');
      addThing('new');
      upload('third', [INIT, ADD_COLUMN]);
      make('update');

      make('revert');

      expect(liveCommit()).toBe('commit=second');
      expect(columns()).toEqual(['name', 'size']);
      expect(things()).toEqual(['old', 'new']);
    });

    it('starts the previous version with an unchanged database if a migration fails', () => {
      upload('second', [
        INIT,
        ADD_COLUMN,
        'ALTER TABLE "Missing" DROP COLUMN "x";',
      ]);

      expect(() => make('update')).toThrow(/restart-after-failure/);

      expect(liveCommit()).toBe('commit=first');
      expect(columns()).toEqual(['name']);
      expect(things()).toEqual(['old']);
      expect(pm2Commands().slice(-2)).toEqual(['start pm2.config.js', 'save']);

      // the failed copy is not used by the next upgrade
      // (backups are named by second and version, which are the same for two upgrades in a test)
      rmSync(inApps('database-backups'), { recursive: true });
      upload('third', [INIT]);
      make('update');
      expect(liveCommit()).toBe('commit=third');
      expect(columns()).toEqual(['name']);
    });

    it('can revert to a version that still has its data in the app folder', () => {
      cpSync(inApps('car-repair'), inApps('backup-car-repair'), {
        recursive: true,
        verbatimSymlinks: true,
      });
      writeFileSync(
        inApps('backup-car-repair/dist/build-info.txt'),
        'commit=previous\n',
      );

      make('revert');

      expect(liveCommit()).toBe('commit=previous');
      expect(things()).toEqual(['old']);
    });

    it('does not touch the running app if there is nothing to revert to', () => {
      expect(() => make('revert')).toThrow();

      expect(liveCommit()).toBe('commit=first');
      expect(existsSync(path.join(home, 'pm2.log'))).toBe(false);
    });
  });
});
