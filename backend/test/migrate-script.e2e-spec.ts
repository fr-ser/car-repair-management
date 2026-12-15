import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/1970-01-01-migrate.js');
const MIGRATIONS = resolve('prisma/migrations');

function runMigrate(db: string, migrations: string) {
  return spawnSync(
    process.execPath,
    [SCRIPT, '--db', db, '--migrations', migrations],
    {
      encoding: 'utf8',
    },
  );
}

function existingMigrations() {
  return readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function appliedMigrations(db: string) {
  const database = new DatabaseSync(db);
  try {
    return database
      .prepare(
        'SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY migration_name',
      )
      .all();
  } finally {
    database.close();
  }
}

describe('scripts/1970-01-01-migrate.js', () => {
  let dir: string;
  let db: string;
  let migrations: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'migrate-script-'));
    db = join(dir, 'test.db');
    migrations = join(dir, 'migrations');
    cpSync(MIGRATIONS, migrations, { recursive: true });
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function addMigration(name: string, sql: string) {
    const migrationDir = join(migrations, name);
    mkdirSync(migrationDir);
    writeFileSync(join(migrationDir, 'migration.sql'), sql);
  }

  it('creates a database that the Prisma CLI considers up to date', () => {
    const result = runMigrate(db, MIGRATIONS);
    expect(result.status, result.stderr).toBe(0);

    const status = execFileSync('npx', ['prisma', 'migrate', 'status'], {
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: `file:${db}` },
    });
    expect(status).toContain('Database schema is up to date!');
  });

  it('accepts a database migrated by the Prisma CLI', () => {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: `file:${db}` },
    });

    const result = runMigrate(db, MIGRATIONS);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('No pending migrations.');
  });

  it('applies only pending migrations', () => {
    expect(runMigrate(db, migrations).status).toBe(0);

    addMigration(
      '99990101000000_add_test_table',
      'CREATE TABLE "TestTable" ("id" INTEGER NOT NULL PRIMARY KEY);\n',
    );
    const result = runMigrate(db, migrations);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Applied 99990101000000_add_test_table');
    expect(result.stdout).toContain('Applied 1 migration(s).');
    expect(appliedMigrations(db).map((row) => row.migration_name)).toEqual([
      ...existingMigrations(),
      '99990101000000_add_test_table',
    ]);
  });

  it('records a failed migration and refuses to continue', () => {
    addMigration('99990101000000_broken', 'THIS IS NOT SQL;\n');

    const first = runMigrate(db, migrations);
    expect(first.status).toBe(1);
    expect(first.stderr).toContain('Migration 99990101000000_broken failed');
    expect(appliedMigrations(db)).toContainEqual(
      expect.objectContaining({
        migration_name: '99990101000000_broken',
        finished_at: null,
      }),
    );

    const second = runMigrate(db, migrations);
    expect(second.status).toBe(1);
    expect(second.stderr).toContain('Failed migrations found');
  });

  it('rejects an applied migration that was modified', () => {
    expect(runMigrate(db, migrations).status).toBe(0);

    writeFileSync(
      join(migrations, '20260411135010_init', 'migration.sql'),
      '-- changed\n',
    );
    const result = runMigrate(db, migrations);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('was modified after it was applied');
  });

  it('rejects a database that is newer than the local migrations', () => {
    addMigration(
      '99990101000000_add_test_table',
      'CREATE TABLE "TestTable" ("id" INTEGER NOT NULL PRIMARY KEY);\n',
    );
    expect(runMigrate(db, migrations).status).toBe(0);

    const result = runMigrate(db, MIGRATIONS);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('missing locally');
  });

  it('rejects a non-empty database without migration history', () => {
    const database = new DatabaseSync(db);
    database.exec('CREATE TABLE "Legacy" ("id" INTEGER)');
    database.close();

    const result = runMigrate(db, migrations);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('must be baselined manually');
  });
});
