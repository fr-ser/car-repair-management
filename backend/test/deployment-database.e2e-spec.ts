import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('backup of deployment-car-repair/database.js', () => {
  let dir: string;
  let db: string;
  let target: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'deployment-database-'));
    db = join(dir, 'production.db');
    target = join(dir, 'backup.db');
    // outside the repository, whose package.json would make it an ES module, like on the production machine
    copyFileSync(
      resolve('../deployment-car-repair/database.js'),
      join(dir, 'database.js'),
    );
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function runBackup() {
    // the script uses the better-sqlite3 of the folder it runs in
    return spawnSync(
      process.execPath,
      [join(dir, 'database.js'), 'backup', db, target],
      { encoding: 'utf8' },
    );
  }

  function createDatabase(file: string) {
    const database = new DatabaseSync(file);
    database.exec(`
      CREATE TABLE thing (name TEXT NOT NULL);
      WITH RECURSIVE counter(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM counter WHERE n < 2000)
      INSERT INTO thing SELECT 'old' || hex(zeroblob(100)) FROM counter;
    `);
    return database;
  }

  function countThings(file: string) {
    const database = new DatabaseSync(file);
    try {
      return database
        .prepare(
          "SELECT COUNT(*) AS count, SUM(name LIKE 'old%') AS old FROM thing",
        )
        .get();
    } finally {
      database.close();
    }
  }

  it('copies the database', () => {
    createDatabase(db).close();

    const result = runBackup();

    expect(result.status, result.stderr).toBe(0);
    expect(countThings(target)).toEqual({ count: 2000, old: 2000 });
  });

  it('undoes a write that was interrupted when the app was stopped', () => {
    const source = join(dir, 'source.db');
    const database = createDatabase(source);
    // the small cache makes SQLite write to the file before the commit
    database.exec(
      "PRAGMA cache_size = 5; BEGIN; UPDATE thing SET name = 'new' || name;",
    );
    // the files as a killed app leaves them
    copyFileSync(source, db);
    copyFileSync(`${source}-journal`, `${db}-journal`);
    database.close();

    const result = runBackup();

    expect(result.status, result.stderr).toBe(0);
    expect(countThings(target)).toEqual({ count: 2000, old: 2000 });
    expect(existsSync(`${db}-journal`)).toBe(false);
    expect(countThings(db)).toEqual({ count: 2000, old: 2000 });
  });

  it('does not create a missing database', () => {
    expect(runBackup().status).toBe(1);
    expect(readdirSync(dir)).toEqual(['database.js']);
  });
});
