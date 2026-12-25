// Database helpers for the deployment Makefile.
// Run it from inside an app install, because it uses that install's better-sqlite3 package.
//
// Usage:
//   node ~/apps/deployment-car-repair/database.js backup <database> <target>  write a consistent copy of the database to <target>
//   node ~/apps/deployment-car-repair/database.js check <database>            fail if the integrity or foreign key check finds problems
//   node ~/apps/deployment-car-repair/database.js migration-count <database>  print the number of migrations applied to the database
//   node ~/apps/deployment-car-repair/database.js install-path                print the absolute path of the database of an install
//                                                                             from before the data folder, from its .env
const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

function requireFromInstall(name) {
  return require(require.resolve(name, { paths: [process.cwd()] }));
}

function getInstallDatabasePath() {
  // dotenv is only a transitive dependency of the backend, so Node's own .env parser is used instead.
  const { DATABASE_URL } = parseEnv(fs.readFileSync('.env', 'utf8'));
  if (!DATABASE_URL)
    throw new Error(`DATABASE_URL is not set in ${path.resolve('.env')}`);
  // Prisma's SQLite URL is "file:<path>", relative to the install the app runs in.
  return path.resolve(DATABASE_URL.replace(/^file:/, ''));
}

function openDatabase(file) {
  const Database = requireFromInstall('better-sqlite3');
  return new Database(file, { fileMustExist: true, readonly: true });
}

async function backup(file, target) {
  if (!target) throw new Error('Usage: database.js backup <database> <target>');
  if (fs.existsSync(target))
    throw new Error(`Backup target ${target} already exists`);
  const database = openDatabase(file);
  try {
    // SQLite's backup API gives a consistent copy, even while the app is writing.
    await database.backup(target);
  } finally {
    database.close();
  }
  console.log(`Backed up ${database.name} to ${target}`);
}

function check(file) {
  const database = openDatabase(file);
  try {
    const integrity = database.pragma('integrity_check');
    const integrityOk =
      integrity.length === 1 && integrity[0].integrity_check === 'ok';
    if (!integrityOk) console.error('Integrity check failed:', integrity);

    const foreignKeyViolations = database.pragma('foreign_key_check');
    if (foreignKeyViolations.length > 0) {
      console.error('Foreign key check failed:', foreignKeyViolations);
    }

    if (!integrityOk || foreignKeyViolations.length > 0) process.exit(1);
  } finally {
    database.close();
  }
  console.log(`Database check passed for ${database.name}`);
}

function migrationCount(file) {
  const database = openDatabase(file);
  try {
    // Prisma (and scripts/1970-01-01-migrate.js) records each migration as a row in "_prisma_migrations".
    // Only finished, not rolled back rows count as applied.
    const table = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_prisma_migrations'",
      )
      .get();
    const count = table
      ? database
          .prepare(
            'SELECT COUNT(*) AS count FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
          )
          .get().count
      : 0;
    process.stdout.write(String(count));
  } finally {
    database.close();
  }
}

async function main() {
  const [command, file, target] = process.argv.slice(2);
  switch (command) {
    case 'backup':
      await backup(file, target);
      break;
    case 'check':
      check(file);
      break;
    case 'migration-count':
      migrationCount(file);
      break;
    case 'install-path':
      process.stdout.write(getInstallDatabasePath());
      break;
    default:
      throw new Error(
        'Usage: database.js backup <database> <target> | check <database> | migration-count <database> | install-path',
      );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
