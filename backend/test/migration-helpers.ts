import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect } from 'vitest';

const SCRIPT = resolve('scripts/1970-01-01-migrate.js');
const MIGRATIONS = resolve('prisma/migrations');

function runMigrate(db: string, migrations: string) {
  const result = spawnSync(
    process.execPath,
    [SCRIPT, '--db', db, '--migrations', migrations],
    { encoding: 'utf8' },
  );
  expect(result.status, result.stderr).toBe(0);
}

/**
 * A temporary database with the schema as it was before the given migration.
 * `applyMigrations` then applies all migrations, so tests insert data in between.
 */
export class MigrationTestDatabase {
  readonly dir: string;
  readonly path: string;
  database: DatabaseSync;

  constructor(migration: string) {
    this.dir = mkdtempSync(join(tmpdir(), `${migration}-`));
    this.path = join(this.dir, 'test.db');

    const earlier = join(this.dir, 'earlier-migrations');
    mkdirSync(earlier);
    for (const name of readdirSync(MIGRATIONS)) {
      if (name === 'migration_lock.toml' || name < migration) {
        cpSync(join(MIGRATIONS, name), join(earlier, name), {
          recursive: true,
        });
      }
    }
    runMigrate(this.path, earlier);

    this.database = new DatabaseSync(this.path);
  }

  applyMigrations() {
    this.database.close();
    runMigrate(this.path, MIGRATIONS);
    this.database = new DatabaseSync(this.path);
  }

  remove() {
    this.database.close();
    rmSync(this.dir, { recursive: true, force: true });
  }
}
