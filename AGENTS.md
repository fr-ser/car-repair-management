# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

Keep this file updated when new patterns emerge.

## Project Overview

A car repair shop management application — monorepo with a NestJS backend and React frontend.
The backend serves frontend static assets in production.
All endpoints are JWT-protected except login.

This project is the successor of a legacy application (`werkstattapp-legacy`, also in the VS Code workspace).
The legacy app defines all business logic and domain rules — refer to it when in doubt about what the application should do.
Do not follow its technical patterns; use the conventions established in this repository instead.

## Tooling Conventions

**Make** is for three things:

- Cross-workspace commands that span multiple packages (`build-all`, `test-all`, `format-all`, `install-all`)
- Multi-step or complex commands that benefit from Makefile's sequential syntax (deployment targets, `test-e2e`, `start-playwright-services`)
- Custom dev commands specific to this project (`start-be`, `start-fe`, `setup-clean-test-database`, `db-create-migration`, trigger commands, `run-prisma-studio`)

**npm run** is for the classic per-package commands only: `dev`, `build`, `test`, `lint`, `format`.
These stay in `package.json` for familiarity — CI, editors, and developers expect them there.

When adding a new command: if it is `dev/build/test/lint/format`, add it to the relevant `package.json`.
Everything else goes in the `Makefile`.

## Documentation

- `README.md`: short overview for people new to the repository (what the app does, quick start, links); keep it short
- `DEVELOPMENT.md`: developer setup, operating systems, running, testing and building
- `backend/README.md`: database migrations, the Dropbox integration and authentication
- `frontend/README.md`: frontend folder structure
- `deployment-car-repair/README.md`: production machine, deployment and operations
- `docs/decisions.md`: architecture decision records; add new decisions there

This file is only for agents: the READMEs and other docs are for humans and must not refer to it, so put anything humans need there instead.

## Commands

### Root (Makefile)

```bash
make install-all          # Install all dependencies
make build-all            # Build both for production
make lint-all             # Lint root, backend, frontend
make format-all           # Auto-fix lint issues (root, backend, frontend)
make test-all             # All tests: frontend, backend, root lint, e2e
make test-e2e             # Build, then run the Playwright e2e tests
make test-e2e-dev         # Playwright e2e tests with UI
```

The root `npm run test` (and `npm run lint`) lints the e2e tests in `tests/`, `playwright.config.ts` and the scripts in `deployment-car-repair/`.

### Remote target (Raspberry Pi) — always use the Makefile as reference

For reference only: agents never run these (see "Never run deployment commands" below).

```bash
make deploy-build-no-test # Build and upload to production machine, without tests
make deploy-upload        # Upload an existing build to production machine
make deploy-upgrade       # Back up the database, migrate a copy, then activate the uploaded version (downtime)
make deploy-revert        # Roll back to the previous version, including its database (downtime)
make deploy-read-version  # Show the deployed commit and the commits on main not deployed yet
make deploy-ssh           # Open SSH terminal on production machine
make deploy-script        # Copy backend/scripts/ to production machine
make deploy-log-to-local  # Pull production log to local (app.log)
make deploy-database-to-local   # Pull production DB to local (backend/production.db)
make deploy-database-to-remote  # Push local production.db to remote as production.copy.db
make deploy-router        # SSH tunnel to Fritz!Box UI
```

Production releases normally run through the manual `deploy` GitHub workflow (see `deployment-car-repair/README.md`).
All remote commands use `SSH_PORT`, `SSH_USER`, and `SSH_ADDRESS` env vars.

### Backend (`backend/`)

```bash
make test                      # Lint + type check + unit + e2e tests
make setup-clean-test-database # Recreate clean test DB
npm run build                  # Compile TypeScript
npm run lint                   # Run ESLint
npm run format                 # Auto-fix ESLint
```

### Frontend (`frontend/`)

```bash
npm run build   # Production build
npm run test    # Lint + unit tests
npm run lint    # Run ESLint
npm run format  # Auto-fix ESLint + Prettier
```

## Architecture

### Tech Stack

- **Backend**: NestJS 12, TypeScript, Prisma ORM, SQLite
- **Frontend**: React 19, React Router v7, TanStack Query v5, MUI v7, Vite 8
- **Auth**: credentials come from the environment (compared in constant time; there is no user table), JWT in an `httpOnly`, `SameSite=Strict` cookie, global `JwtAuthGuard` on all routes.
  There are three roles (`backend/src/auth/auth.dto.ts`, documented under "User roles" in `README.md`): `user` (`USERNAME`/`PASSWORD`, the workshop), the optional `administration` (`ADMINISTRATION_USERNAME`/`ADMINISTRATION_PASSWORD`, like `user` plus the debug tools) and the optional `readonly` (`READONLY_USERNAME`/`READONLY_PASSWORD`, the API login for AI assistants), enforced by the global `ReadOnlyGuard`.
  `@Roles(...)` from `auth.decorator.ts` limits an endpoint to some roles (global `RolesGuard`); the debug endpoints `/api/sql`, `/api/logs`, `/api/database-overview` and `/api/fail2ban/status` are limited to `administration` and `readonly`.
  Tokens from before the roles carry `admin` or no role and count as `user` (`roleOfToken`).
  `GET /api/auth/me` returns the user name and role for the frontend.
  On routes marked `@AllowBasicAuth()` (the debug endpoints) the read-only user may also send HTTP Basic auth instead of the cookie.
  `POST /api/auth/sign-out` clears the cookie ("Abmelden" in the `MenuBar`)
- **Testing**: Vitest (unit + backend e2e), Playwright (full e2e)
- **Package manager**: npm

### Backend structure (`backend/src/`)

Domain modules: `auth/`, `cars/`, `clients/`, `articles/`, `orders/`. Each module follows NestJS convention (module, controller, service, DTOs).

`app-logs/` exposes the application log at `GET /api/logs` (with grep-like filters and a minimum `level`) so it can be read without SSH; see `deployment-car-repair/README.md`.
`common/app-logger.ts` (`AppLogger`) is the Nest logger: German-time timestamps and the prefix with the level on every line, stack traces included, so filtering by level keeps them.
`main.ts` sets it before anything else and registers `common/process-error-handlers.ts`, which logs uncaught exceptions and unhandled rejections as `FATAL` and then exits; log through a Nest `Logger`, not `console`, so lines keep the prefix.
The request log (`common/middleware/request-logger.ts`) logs status 5xx as `ERROR` and rejected logins, scanners and non-browsers as `WARN`; morgan escapes control characters in token values, so the level is added by the format function, not by a token.
Each request line names the user (`getRequestUser`): the user name the auth guard put on `request.user`, `invalid-credentials` (at `WARN`) when a username and password were checked and rejected (`markInvalidCredentials` in `auth/invalid-credentials.ts`, called by the sign-in and the Basic auth check), `invalid-token` for a 401 to a request with a login cookie, otherwise `-` (also for pages and static files, which are not authenticated).
fail2ban on the production machine blocks IP addresses after too many `invalid-credentials` lines (see "fail2ban" in `deployment-car-repair/README.md`), so the app has no login limit of its own.
Two more jails block addresses after too many `[scanner]` lines and, more leniently, `[non-browser]` lines rejected with the user `-`; the scanner check runs before the browser check, so scanners are tagged `[scanner]` also without browser headers.
Their filter (`deployment-car-repair/fail2ban/filter.d/car-repair.conf`, one `mode` per jail) matches the colored request lines of the log file, so a change of the request line, its tags or `AppLogger`'s prefix needs a change there too; `test/fail2ban-filter.e2e-spec.ts` checks the filter against real log lines.
`fail2ban/` returns the jails and bans at `GET /api/fail2ban/status` by running `fail2ban-client` with `sudo -n`, because the app does not run as root.
`app-info/` returns `PUBLIC_URL` at `GET /api/app-info`; the frontend's `PublicUrlHint` shows it to users who opened the app by IP address.
`daily-tasks/dyndns.service.ts` updates the DNSExit entry `DYNDNS_HOST` every 12 minutes, only when the public IP address changed.
`sql-query/` runs one read-only SQL statement at `POST /api/sql` on a separate `better-sqlite3` connection opened with `readonly: true`, so the read-only user may call it too (with `@AllowReadOnly()`).
The frontend has a debug page (`frontend/src/pages/debug/`) with a "Logs" tab, which shows the filtered logs inline or downloads those of the last search (its level buttons search right away), a "fail2ban" tab with the jails and bans (it loads when first opened, as `fail2ban-client` starts slowly on the Pi), a "Datenbank" tab with the count and newest `createdAt` of the major tables (`database-overview/`, `GET /api/database-overview`) and an "SQL" tab for `/api/sql`; only the administration user sees its "Debug" navigation item in the `MenuBar` and its content.
All tabs stay rendered (hidden when inactive), so their inputs and results remain when switching.

Key cross-cutting concerns in `common/`:

- `common/middleware/https.middleware.ts`: with `USE_HTTPS`, `main.ts` also starts an HTTPS server on the same Express app; plain HTTP requests by host name are redirected to HTTPS, those by IP address stay on HTTP, and `/.well-known/acme-challenge/` is served for certbot before the redirect and the browser check

- Global JWT auth guard applied to all endpoints
- Global validation pipe with `transform: true`
- `src/app-setup.ts` (`configureApp`) holds the setup shared by `main.ts` and the backend e2e tests (`test/helpers.ts`); add app-wide setup there so tests run the same app
- `createExpressServer` in `src/app-setup.ts` builds the Express server with the middleware that runs before Nest's (request logger, HTTPS redirect, browser and scanner checks); tests that need the request log lines use it too
- Request logging via morgan middleware

The backend also serves the compiled frontend as static files.

### Frontend structure (`frontend/src/`)

- `pages/` — Route-level page components
- `components/` — Reusable UI components (e.g. `DecimalTextField`, `MaskedTextField`, `MenuBar`)
- `services/backend-service.ts` — Centralized HTTP client for all API calls
- `hooks/` — Custom hooks: `useNotification`, `useConfirmation`, `useDebounce`
- `types/` — Shared TypeScript types
- `theme.ts` — MUI theme

State management uses TanStack Query for all server state.
Render query results directly (`data`, `error`); do not copy them into `useState`, which lets a late response overwrite newer data.
The app uses German locale (dayjs, date formats).

### Data model

**Client** — has many **Cars** (optional FK).
**Car** stores extensive vehicle details (registration, engine, service dates).
**Article** is inventory.
**Order** (Auftrag) — belongs to one **Car** and one **Client**.
Has many **OrderPositions** (headings or items).
Items can reference an **Article** (adjusts article inventory on save/update/delete).
**Document** (invoice or offer) is a snapshot of an order with its own **DocumentPositions**, numbered `YY-MM-###` (offers `-K`); it keeps only the order id, without a foreign key.

Dates are stored as strings in SQLite (no native Date type).
Calendar dates (e.g. `orderDate`, `birthday`) are ISO dates (`YYYY-MM-DD`) with a year between 1900 and 2100, validated with `@IsIsoDate()` from `backend/src/common/class-validators.ts`.
Frontend date pickers use the same range via `MIN_DATE` and `MAX_DATE` from `frontend/src/utils/dates.ts`.
Points in time (e.g. `createdAt`, `updatedAt`) are Prisma `DateTime` columns, stored as UTC text in the format Prisma writes (`YYYY-MM-DDTHH:MM:SS.SSS+00:00`).
Raw SQL that writes timestamps must use that format too (e.g. `strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')`), because SQLite compares them as plain text.

### Database migrations

Schema changes go through `make db-create-migration` (Prisma migrate) and are committed as `backend/prisma/migrations/<timestamp>_<name>/migration.sql`.
Never edit a migration that is already on `main`; add a new one instead.
Data backfills that belong to a schema change go into the same `migration.sql`.
A migration that changes data gets a spec in `backend/test/` built on `MigrationTestDatabase` (`backend/test/migration-helpers.ts`).
Data-only fixes (e.g. production typos) are hand-written migrations that only apply while the wrong value is still stored.
Production applies migrations with `backend/scripts/1970-01-01-migrate.js` (Prisma-compatible, `node:sqlite` only) during `make deploy-upgrade`, because the Prisma CLI cannot run there.
`make deploy-upgrade` first backs up the live database to `~/apps/database-backups/` and migrates a copy in the uploaded install; it only activates that install if the migrations and checks succeed (`deployment-car-repair/Makefile` and `database.js`).
See `backend/README.md` for the full workflow.

### API conventions

- Base path: `/api/`
- List endpoints support `page` (1-based), `limit` (default 10, max 100), and `search` query params
- Auth via JWT cookie; sign-in at `POST /api/auth/sign-in`
- Updates are `PATCH` requests: a missing field stays unchanged, `null` clears it.
  Frontend forms therefore send an emptied optional field as `null`, never leave it out.
- Article ids are user-defined (part numbers may contain `/`), so encode them with `encodeURIComponent` in URLs; they cannot change after creation, because order positions refer to them by value.
- The read-only user may only call `GET`/`HEAD` endpoints.
  A non-`GET` endpoint that changes nothing (e.g. `POST /api/documents/bulk-pdf`, which only sends ids in the body) needs `@AllowReadOnly()` from `backend/src/auth/auth.decorator.ts`.
  Never let a `GET` endpoint change data, because the read-only user can call it.

### CI (GitHub Actions)

Jobs install npm dependencies through the composite action `.github/actions/install-dependencies`.
It caches the `node_modules` folders of the given packages, keyed on the Node.js version and their `package.json` and `package-lock.json` files, and skips `npm ci` on a cache hit.
The `deploy` job deliberately does not use it: production builds always start from a fresh `npm ci`.

### Environment

- Dev DB: `backend/dev.db`, Test DB: `backend/test.db`
- Dev env file: `backend/.env.development`; test env: `backend/.env.test`
- Dev log file: `make start-be` also appends the backend output to `backend/car-repair-dev.log` (`LOG_FILE_PATH` in `.env.development`), so `/api/logs` and the debug page work locally
- Default local credentials: `user` / `local` (workshop), `admin` / `local` (administration), `reader` / `local` (read-only)

### Import ordering (Prettier)

Enforced by `@trivago/prettier-plugin-sort-imports`: external packages → `@/` paths → relative imports.
Single quotes throughout.

### Import paths (Frontend)

Prefer `@/src/...` absolute imports over relative ones.
Allowed exceptions:

- Direct siblings in the same directory (e.g. `./utils`)
- Test files going one level up to the file under test (e.g. `../ComponentName` from a `__tests__/` folder)

### Exports (Frontend)

Use named exports throughout (`export function Foo`, `export const bar`).
Exception: when a file has a single export whose name matches the filename, use a default export (e.g. `export default function LoginPage` in `LoginPage.tsx`, `export default theme` in `theme.ts`).

### Language

All non-user-facing values must be in English: variable names, constants, enum values, database field values, seed data content, comments, commit messages, test descriptions, and any other code-level strings.
German is only used where it is directly displayed to the end user in the UI (e.g. button labels, column headers, form labels, error messages shown on screen).

### Error handling

- Keep try-catch blocks as small as possible — only the operations that can actually throw should be inside.
  This makes error attribution clear and avoids the anti-pattern of thoughtless global try-catch sections with generic handling.

### Data validation

- Data already in the database should be considered correct.
  SQLite's column types are loose, so where that is not enough we rely on backend validation at write time instead.
- If we find a case where stored data needs to be correct but the write path lacks validation for it, add the missing validation there (DTOs with `class-validator`) rather than re-checking or type-guarding the value every time it is read.

## AI Agent instructions

- **IMPORTANT: Never run deployment commands.**
  Do not run the `deploy-*` Makefile targets, the targets in `deployment-car-repair/Makefile`, `scp` or `rsync` transfers, or SSH commands targeting the production machine.
  Deployment must always be done manually by the user.

- Plans should not include manual testing steps.
  Verification sections should only reference automated tests (unit, e2e).

- **Branch names in cloud sessions must be human understandable.**
  Name branches after the change they contain (e.g. `feat/backup-failure-email`, `fix/duplicate-document-numbers`), not after the session or with random IDs (e.g. not `ccr-7a9e2611-1m9c75` or `claude/friendly-bell-uu3tsv`).
  This is the user's explicit permission to push to such a branch: when a cloud session assigns a generated branch name, create a human understandable branch instead and push there.

- In markdown files, use one sentence per line in prose paragraphs.

- **CRITICAL: Never touch or read production environment files.**
  Never read, open, inspect, edit, or touch any production environment files in this repository (such as `.env.production`, `backend/.env.production`, `frontend/.env.production`, or any file containing production environment configurations).
  These files contain sensitive production secrets and credentials and must remain strictly untouched and unread by agents under all circumstances.

- **Never read or write gitignored files without approval.**
  This includes local configuration and environment files (`.env`, `deployment/production/`, `.envrc`) and any other file listed in `.gitignore`.
  These may contain secrets or configuration that must not be accessed or modified by an agent unless the user explicitly approved it.

- **The app must keep working over plain HTTP** — it is reachable from the internet, not only in the local network.
  The router forwards port 80 to the app, so it is opened by domain name, by the router's public IP address, and sometimes by the Raspberry Pi's local IP address.
  Treat every endpoint as exposed to the internet: scanners hit it constantly (see `blockScannersMiddleware` and `BLOCK_NON_BROWSERS`).
  HTTPS for the domain is optional (`USE_HTTPS`, see `deployment-car-repair/README.md`): plain HTTP requests by IP address are never redirected, only those by host name.
  Do not use browser APIs that require a secure context (e.g. `crypto.randomUUID`, `navigator.clipboard`, Web Bluetooth, etc.).
  Use plain alternatives instead (e.g. a module-level counter or `Math.random()`-based ID for local keys).

- **The local setup must work on macOS and on Linux, including WSL on Windows** (see "Operating systems" in `DEVELOPMENT.md`).
  Do not hard-code absolute paths of tools or files (e.g. `/usr/bin/curl`, `/tmp/...`); put local files in the package folder and add them to `.gitignore`.
  Spawn Node.js with `process.execPath`, not `'node'`.
  `package.json` scripts must also run in `cmd.exe`, which npm uses on Windows: no Unix commands (e.g. `rm`) and no `VAR=value command`; use the `Makefile` instead.
  Never override `PATH` as a make variable (e.g. `make foo PATH=bar`): make passes it to the recipes as their search path.

- **Backend scripts (`backend/scripts/`) must be plain `.js` files using only Node.js built-ins.**
  The production machine (Raspberry Pi ARMv7) compiles native addons only very slowly and `prisma generate` fails there.
  Use `node:sqlite` (built into Node.js ≥ 22.5) for database access.
  Run with `node scripts/foo.js`, not `yarn tsx`.

- **Node.js stays on version 22.**
  The production machine is a Raspberry Pi 2 (ARMv7, 32-bit only) that cannot be replaced, and Node.js 24 and later have no official ARMv7 builds.
  `.tool-versions` holds the exact version for development and CI, and `engines.node` with `engine-strict=true` in each package's `.npmrc` makes npm refuse other versions.
  `engine-strict` also checks the `engines` of dependencies: if one needs a newer Node.js 22 release, raise `.tool-versions` within 22.
  `engines.npm` limits npm to version 10, the one bundled with Node.js 22, because npm 11 writes lockfiles in another format (e.g. `libc` fields) that npm 10 rewrites on every `npm install`.
  Do not update npm separately; generate lockfiles with the npm of `.tool-versions`.
  The server may run an older Node.js 22 release (the paths in `deployment-car-repair/`), so production dependencies must still support it.
  Do not raise these or the Node.js paths in `deployment-car-repair/`, and do not use language or API features that need Node.js newer than 22.
  See `deployment-car-repair/README.md` for what an update would require.

- **Native backend production dependencies need a prebuilt ARMv7 binary for Node 22.**
  The production machine runs `npm install --omit=dev` when `backend/package-lock.json` changes.
  Without a usable prebuild it compiles the addon from source, which takes around 25 minutes for better-sqlite3.
  Before updating such a package (e.g. `better-sqlite3`), check that its release ships a `linux-arm` prebuild for Node ABI 127 (better-sqlite3 13 does not, so it stays on 12.x).
  `backend/package.json` forces every copy of `better-sqlite3` onto the 12.x range with `overrides`, and `backend/src/prisma/better-sqlite3-version.spec.ts` fails if the lockfile resolves anything else.
