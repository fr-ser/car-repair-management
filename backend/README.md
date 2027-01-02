# Backend

Available commands can be found with: `make help`

## Database Migrations

The schema lives in `prisma/schema.prisma` and every change to it ships as a Prisma migration in `prisma/migrations/`.

### Creating a migration

1. Edit `prisma/schema.prisma`.
2. Run `make db-create-migration` and give the migration a descriptive name.
   This generates `prisma/migrations/<timestamp>_<name>/migration.sql`, applies it to `dev.db`, and regenerates the Prisma client.
3. Review the generated SQL and commit it together with the schema change.
   SQLite cannot alter columns in place, so Prisma often rebuilds the whole table (`RedefineTables`); check that existing data is copied over as intended.
4. If existing rows need new values (backfills), add the SQL to the same `migration.sql` before committing.
   Test data changes with a spec in `test/` (e.g. `test/remove-duplicate-records-migration.e2e-spec.ts`): `MigrationTestDatabase` from `test/migration-helpers.ts` creates a database with the schema before the migration, the spec inserts rows, then applies all migrations.
   Delete the spec once production has run the migration.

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

### Import of the legacy application

The import of the JSON backup of the legacy application, which shows how its data corresponds to the current one, is only in the git history:

```bash
git show ba07f19:backend/scripts/2026-04-11-import-backup.ts
```

## Dropbox Integration

The app uses Dropbox for backups.
It needs a Dropbox app and its `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET` and `DROPBOX_REFRESH_TOKEN` in the environment.
[Get a Dropbox refresh token](https://gist.github.com/fr-ser/bf34fdc2ca83a05618d12080d059d0cb) describes how to set up the Dropbox app and get these values.
The app needs all permissions listed there.

## Authentication

All endpoints except the sign-in need the login cookie, which `POST /api/auth/sign-in` sets.
Locally, sign in with `curl` and send the cookie with every request:

```sh
curl -c car-repair-session.txt -H 'Content-Type: application/json' \
  -d '{"userName": "admin", "password": "local"}' localhost:8080/api/auth/sign-in
curl -b car-repair-session.txt localhost:8080/api/articles
```

The `task-*` targets in the `Makefile` work the same way and use the same cookie file, which git ignores.
Locally, `admin` is the administration user; the workshop user is `user` (see "Logins and permissions" in the root `README.md`).
For production see `deployment-car-repair/README.md`.

### Adding a login

The permissions are in `src/auth/permissions.ts`, and `AuthService.users()` gives each login its list.

1. Add the two environment variables to `src/config.ts`, where the usernames must differ, and to the tables in the root `README.md` and `deployment-car-repair/README.md`.
2. Add the login with its permissions to `AuthService.users()`.

By default, `GET` is open to every user, `DELETE` needs `data:delete` and everything else `data:edit`, so a new endpoint is protected without further work.
For a finer limit, add a permission to `src/auth/permissions.ts` and to `Permission` in `frontend/src/services/backend-service.ts`, then:

- put `@RequirePermission(...)` on the endpoint
- wrap its button in the web interface in `<IfPermitted>`
- check it for the tools of AI assistants with the same data in `src/mcp/mcp.service.ts`

### AI assistants

AI assistants use the MCP endpoint `/api/mcp` (`src/mcp/`), which does not accept the login cookie but an access token.
The app issues these tokens itself through OAuth 2.1 (`src/oauth/`):

1. The assistant finds the login through the metadata under `/.well-known/oauth-*` and registers itself.
   The registration is not stored: the client id contains it, signed by the app.
2. It opens `/oauth/authorize`, a page of the web interface, where the signed-in user allows the access and decides whether the assistant may only read (scope `read`) or also change data (scope `read write`).
   The decision of the user counts, not the scope that the assistant asked for.
3. It gets an access token for an hour and a refresh token, which every use replaces.
   Only hashes of the refresh tokens are stored, in the table `OAuthGrant`.

The tokens only work for `/api/mcp`, not for the rest of the API.

To try it locally, start the backend and the frontend and connect an assistant on the same computer:

```bash
claude mcp add --transport http car-repair-local http://localhost:5173/api/mcp
```

A new tool is added in `src/mcp/mcp-read-tools.ts` if it only reads, else in `src/mcp/mcp-write-tools.ts`, whose tools only connections with write access get.
Tools for investigating problems of the app, such as SQL queries and the logs, are in `src/mcp/mcp-administration-tools.ts`: only assistants that the administration connected get them, and they only read.
The input of the tools that change data is described in `src/mcp/mcp-write-schemas.ts` and checked by the same DTOs as the API, so a new field of a DTO needs to be added there too.
What only the tools check, such as the positions of an order, is in `src/mcp/mcp-order-positions.ts`.
The tools that create a client, car or order refuse a possible duplicate until the assistant confirms that the user wants a new one.
The API saves duplicates, as the web interface warns about clients and cars while the user enters them.
The tools that create a record also return a `deletionKey`, with which the same chat can delete the record for an hour (`src/mcp/mcp-deletion.ts`, see ADR-017 in `docs/decisions.md`).
The business rules that an assistant cannot know, such as when to ask about the price of labor, and the steps of an invoice are in `src/mcp/mcp-instructions.ts`.
How the people in the workshop work, e.g. that they dictate, and how to guide them through an invoice is in there too, but only assistants that were connected with the workshop login get it (see ADR-015 in `docs/decisions.md`).
The search tools also return records that are only spelled alike or sound alike (`src/common/similar-text.ts`), as users dictate; the search of the web interface and the API does not.
It compares all records in memory, so watch how long it takes on the production machine: the request lines of `/api/mcp` in the log have the time, which is many times that of a development machine.
`search_earlier_positions` finds parts and prices in earlier orders, because most parts are bought for one order and are no articles.

For setting it up in production see `deployment-car-repair/README.md`.
