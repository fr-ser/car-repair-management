# Backend

Available commands can be found with: `make help`

## Folder Structure

```txt
src/
├── main.ts                 # Entry point
├── app.module.ts           # Root module
├── some-module/
│   ├── dto/                # Data Transfer Objects
│   ├── users.controller.ts
│   ├── users.service.ts
│   └── users.module.ts
├── common/                       # Shared code
│   ├── interfaces                # TypeScript interfaces
│   ├── any-other-common-thing
│   └── utils/                    # Global helpers go here
└── config.ts                     # Configuration
```

## Database Migrations

The schema lives in `prisma/schema.prisma` and every change to it ships as a Prisma migration in `prisma/migrations/`.

### Creating a migration

1. Edit `prisma/schema.prisma`.
2. Run `make db-create-migration` and give the migration a descriptive name.
   This generates `prisma/migrations/<timestamp>_<name>/migration.sql`, applies it to `dev.db`, and regenerates the Prisma client.
3. Review the generated SQL and commit it together with the schema change.
   SQLite cannot alter columns in place, so Prisma often rebuilds the whole table (`RedefineTables`); check that existing data is copied over as intended.
4. If existing rows need new values (backfills), add the SQL to the same `migration.sql` before committing.
   Test data changes with a spec in `test/` (e.g. `test/fix-legacy-timestamps-migration.e2e-spec.ts`): `MigrationTestDatabase` from `test/migration-helpers.ts` creates a database with the schema before the migration, the spec inserts rows, then applies all migrations.

Never edit a migration once it is on `main`: deployments refuse to run when an applied migration's checksum changed.
Fix mistakes with a new migration instead.

### Applying migrations

- **Dev**: `make db-create-migration` applies pending migrations to `dev.db`; `make db-init` recreates it from scratch.
- **Tests**: `make setup-clean-test-database` recreates `test.db` from all migrations.
- **Production**: the Raspberry Pi cannot run the Prisma CLI.
  `prisma migrate` needs Prisma's native `schema-engine` binary, which Prisma only publishes for x64 and 64-bit ARM, not for the Pi's 32-bit ARM (ARMv7).
  The app itself is not affected because Prisma 7's client is plain TypeScript running on the `better-sqlite3` driver adapter.
  `scripts/1970-01-01-migrate.js` replicates `prisma migrate deploy` with `node:sqlite` and uses the same `_prisma_migrations` table, so both tools can be used on the same database.
  It runs automatically during `make deploy-upgrade` (see `deployment-car-repair/README.md`).

To try a migration against a copy of the production database locally:

```bash
make deploy-database-to-local
node scripts/1970-01-01-migrate.js --db ./production.db
```

## Dropbox Integration

The app uses Dropbox for backups.
You need a Dropbox app with `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET`, and `DROPBOX_REFRESH_TOKEN` set in your environment.

### Getting a refresh token

This is a one-time setup step.
Refresh tokens do not expire unless explicitly revoked.

**1. Register the redirect URI in your Dropbox app.**
Go to the [Dropbox app console](https://www.dropbox.com/developers/apps), open your app, and add `http://localhost` under _OAuth 2 → Redirect URIs_.

**2. Run the helper script** from the repo root:

```bash
make dropbox-refresh-token
```

The script requires `DROPBOX_CLIENT_ID` and `DROPBOX_CLIENT_SECRET` to be set (via `.envrc` or exported manually).
It will print a Dropbox authorization URL, wait for you to paste the resulting auth code, then print the `DROPBOX_REFRESH_TOKEN` value to add to your `.envrc`.

**3. Add the token to `.envrc`.**

```bash
export DROPBOX_REFRESH_TOKEN=<value printed by the script>
```

## Authentication

All endpoints except the sign-in need the login cookie, which `POST /api/auth/sign-in` sets.
Locally, sign in with `curl` and send the cookie with every request:

```sh
curl -c car-repair-session.txt -H 'Content-Type: application/json' \
  -d '{"userName": "admin", "password": "local"}' localhost:8080/api/auth/sign-in
curl -b car-repair-session.txt localhost:8080/api/articles
```

The `task-*` targets in the `Makefile` work the same way and use the same cookie file, which git ignores.
Locally, `admin` is the administration user; the workshop user is `user` (see "User roles" in the root `README.md`).
For the read-only login and production see `deployment-car-repair/README.md`.
