/**
 * Applies pending Prisma migrations to a SQLite database without the Prisma CLI.
 *
 * The production machine (Raspberry Pi ARMv7) cannot run `prisma migrate deploy`:
 * it needs Prisma's native `schema-engine` binary, which is not published for 32-bit ARM.
 * So this script replicates it with `node:sqlite` only.
 * It reads and writes the same `_prisma_migrations` table as Prisma,
 * so databases stay interchangeable between this script and the Prisma CLI.
 *
 * Run from the backend/ directory (locally) or the app directory (production):
 *
 *   node scripts/1970-01-01-migrate.js --db ./production.db [--migrations ./prisma/migrations]
 */

const { DatabaseSync } = require('node:sqlite');
const { createHash, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// ---------------------------------------------------------------------------
// Args
// ---------------------------------------------------------------------------

function parseArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

const dbArg = parseArg('--db');
const migrationsArg = parseArg('--migrations') ?? './prisma/migrations';

if (!dbArg) {
  console.error(
    'Usage: node scripts/1970-01-01-migrate.js --db <target.db> [--migrations <dir>]',
  );
  process.exit(1);
}

if (!fs.existsSync(migrationsArg)) {
  console.error(`Migrations directory not found: ${migrationsArg}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

function readLocalMigrations(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => {
      const sqlPath = path.join(dir, name, 'migration.sql');
      if (!fs.existsSync(sqlPath)) fail(`Missing ${sqlPath}`);
      const sql = fs.readFileSync(sqlPath);
      return {
        name,
        sql: sql.toString('utf8'),
        // Prisma stores the sha256 hex digest of the raw file content
        checksum: createHash('sha256').update(sql).digest('hex'),
      };
    });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const db = new DatabaseSync(dbArg);

const hasMigrationTable = db
  .prepare(
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_prisma_migrations'",
  )
  .get();

if (!hasMigrationTable) {
  const userTables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    )
    .all();
  if (userTables.length > 0) {
    fail(
      'The database has tables but no _prisma_migrations table. ' +
        'It was not created through migrations and must be baselined manually.',
    );
  }
  // Same definition Prisma uses, so the Prisma CLI can keep working with this database.
  db.exec(`CREATE TABLE "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
)`);
}

const applied = db
  .prepare(
    'SELECT migration_name, checksum, finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL',
  )
  .all();

const failed = applied.filter((row) => row.finished_at === null);
if (failed.length > 0) {
  fail(
    `Failed migrations found: ${failed.map((row) => row.migration_name).join(', ')}. ` +
      'Restore the database from the backup before retrying.',
  );
}

const local = readLocalMigrations(migrationsArg);
const localByName = new Map(local.map((m) => [m.name, m]));
const appliedByName = new Map(applied.map((row) => [row.migration_name, row]));

for (const row of applied) {
  const migration = localByName.get(row.migration_name);
  if (!migration) {
    fail(
      `Migration ${row.migration_name} is applied to the database but missing locally. ` +
        'The database is newer than this application version.',
    );
  }
  if (migration.checksum !== row.checksum) {
    fail(`Migration ${row.migration_name} was modified after it was applied.`);
  }
}

const pending = local.filter((m) => !appliedByName.has(m.name));

if (pending.length === 0) {
  console.log('No pending migrations.');
  process.exit(0);
}

const insert = db.prepare(
  'INSERT INTO _prisma_migrations (id, checksum, migration_name, started_at, applied_steps_count) VALUES (?, ?, ?, ?, 0)',
);
const markFinished = db.prepare(
  'UPDATE _prisma_migrations SET finished_at = ?, applied_steps_count = 1 WHERE id = ?',
);
const markFailed = db.prepare(
  'UPDATE _prisma_migrations SET logs = ? WHERE id = ?',
);

for (const migration of pending) {
  const id = randomUUID();
  // Prisma stores timestamps as unix milliseconds in SQLite
  insert.run(id, migration.checksum, migration.name, Date.now());
  try {
    // Like Prisma, run the script as-is: Prisma-generated SQLite migrations
    // contain PRAGMA statements that do not work inside a transaction.
    db.exec(migration.sql);
  } catch (err) {
    markFailed.run(String(err && err.stack ? err.stack : err), id);
    fail(`Migration ${migration.name} failed: ${err.message}`);
  }
  markFinished.run(Date.now(), id);
  console.log(`Applied ${migration.name}`);
}

console.log(`Applied ${pending.length} migration(s).`);
db.close();
