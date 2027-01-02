# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

Keep this file stable: it holds conventions and rules that an agent cannot infer from the code.
Do not describe features, endpoints, pages, environment variables or operations here; they belong in the documentation listed below, and the code shows how they work.
Only change this file when a new convention or rule emerges, or when a rule here becomes wrong.

## Project Overview

A car repair shop management application — monorepo with a NestJS backend and React frontend.
The backend serves frontend static assets in production.
All endpoints are JWT-protected except login.

This project is the successor of a legacy application (`werkstattapp-legacy`, also in the VS Code workspace).
The legacy app defines all business logic and domain rules — refer to it when in doubt about what the application should do.
Do not follow its technical patterns; use the conventions established in this repository instead.

## Documentation

- `README.md`: short overview for people new to the repository (what the app does, quick start, logins and permissions, links); keep it short
- `DEVELOPMENT.md`: developer setup, operating systems, running, logging, testing and building
- `backend/README.md`: database migrations, the Dropbox integration and authentication
- `frontend/README.md`: drafts of new entries and translations
- `deployment-car-repair/README.md`: production machine, deployment and operations (environment variables, HTTPS, logs, debug endpoints, fail2ban, AI assistants)
- `docs/decisions.md`: architecture decision records; add new decisions there

When a change adds or changes a feature, update the doc that covers it, not this file.
This file is only for agents: the READMEs and other docs are for humans and must not refer to it, so put anything humans need there instead.

## Tooling Conventions

**Make** is for three things:

- Cross-workspace commands that span multiple packages (`build-all`, `test-all`, `format-all`, `install-all`)
- Multi-step or complex commands that benefit from Makefile's sequential syntax (deployment targets, `test-e2e`)
- Custom dev commands specific to this project (`start-be`, `start-fe`, `setup-clean-test-database`, `db-create-migration`)

**npm run** is for the classic per-package commands only: `dev`, `build`, `test`, `lint`, `format`.
These stay in `package.json` for familiarity — CI, editors, and developers expect them there.

When adding a new command: if it is `dev/build/test/lint/format`, add it to the relevant `package.json`.
Everything else goes in the `Makefile`.

## Commands

`make help` lists the targets of each Makefile.

```bash
make install-all          # Install all dependencies
make build-all            # Build both for production
make lint-all             # Lint root, backend, frontend
make format-all           # Auto-fix lint issues (root, backend, frontend)
make test-all             # All tests: frontend, backend, root lint, e2e
make test-e2e             # Build, then run the Playwright e2e tests

cd backend && make test   # Lint + type check + unit + e2e tests
cd frontend && npm run test # Lint + unit tests
```

The root `npm run test` (and `npm run lint`) lints the e2e tests in `tests/`, `playwright.config.ts` and the scripts in `deployment-car-repair/`.

## Architecture

### Tech Stack

- **Backend**: NestJS, TypeScript, Prisma ORM, SQLite
- **Frontend**: React, React Router, TanStack Query, MUI, Vite
- **Testing**: Vitest (unit + backend e2e), Playwright (full e2e)
- **Package manager**: npm

The versions are in each `package.json`.

### Auth

- Credentials come from the environment; there is no user table (ADR-002 in `docs/decisions.md`, logins under "Logins and permissions" in `README.md`).
- The login is a JWT in an `httpOnly`, `SameSite=Strict` cookie, checked by a global `JwtAuthGuard`.
- Permissions are defined in `backend/src/auth/permissions.ts` and given to the logins in `AuthService`; check permissions, never usernames.
  A global guard requires `data:delete` for `DELETE` and `data:edit` for every other request that is no `GET`.
  Change that with the decorators in `backend/src/auth/auth.decorator.ts` (`@RequirePermission(...)`, `@AnyUser()`, `@Public()`), not inside handlers.
  Every button that changes or deletes data goes into `<IfPermitted>`, and the MCP tools must check the same permission as the API (see "Adding a login" in `backend/README.md`).
- AI assistants use `/api/mcp` with OAuth tokens instead of the cookie (`backend/src/oauth/`, `backend/src/mcp/`).
  Every MCP request is a `POST`, so the guards cannot tell reading from writing: put a tool that changes data into `mcp-write-tools.ts`, which only connections with write access get and which logs what was saved, and check its input with the DTO of the API.
  MCP tools must not delete anything, except positions of an order that the assistant names (ADR-010) and what the assistant created in the same chat (ADR-017).
  A tool that creates a new kind of record needs an entry in `mcp-deletion.ts`, which refuses to delete a record that others use; never return its `deletionKey` from any other tool and never log it.
  Put a tool for investigating problems of the app, such as SQL queries and logs, into `mcp-administration-tools.ts`, which only connections of the administration get, such as those of coding agents (ADR-013).
  Use `z.strictObject` for the input of every tool: an assistant that uses an unknown field must get an error, not an unfiltered list.
  An assistant knows the business only from the instructions and the tool descriptions, never from the READMEs.
  When a business rule, status, default or calculation changes, check whether these texts (`mcp-instructions.ts`, `mcp-read-tools.ts`, `mcp-write-tools.ts`, `mcp-write-schemas.ts`) still match and update them in the same change.

### Backend (`backend/src/`)

- Domain modules (e.g. `cars/`, `clients/`, `articles/`, `orders/`) follow the NestJS convention: module, controller, service, DTOs.
- `app-setup.ts` holds the setup shared by `main.ts` and the backend e2e tests (`test/helpers.ts`): `configureApp` for app-wide Nest setup and `createExpressServer` for the middleware that runs before Nest's.
  Add app-wide setup there so the tests run the same app.
- `common/prisma-exception.filter.ts` answers unknown ids with 404 and duplicates and references with 409; do not check for them in each service.
- Log through a Nest `Logger`, never `console`, so every line gets the level prefix of `common/app-logger.ts`; filtering the log by level relies on it.
- fail2ban on the production machine parses the request log lines.
  A change of the request line, its tags or the logger's prefix needs a change of `deployment-car-repair/fail2ban/filter.d/car-repair.conf`; `test/fail2ban-filter.e2e-spec.ts` checks them against each other.
- Never shorten the production log to a part of its content, copy it back or replace it (see "Rules for the log file" in `deployment-car-repair/README.md`).

### Frontend (`frontend/src/`)

- `pages/` — Route-level page components
- `components/` — Reusable UI components
- `services/backend-service.ts` — Centralized HTTP client for all API calls
- `hooks/` — Custom hooks (e.g. `useNotification`, `useConfirmation`)
- `types/` — Shared TypeScript types

State management uses TanStack Query for all server state.
The app has one query client, provided in `main.tsx`, so all components share one cache; do not create another one in a component (tests render with `renderWithQueryClient` from `src/test-helpers/`).
Render query results directly (`data`, `error`); do not copy them into `useState`, which lets a late response overwrite newer data.
The texts of the web interface go through i18next and are fixed to German for now; see "Translations" in `frontend/README.md`.
Every text it shows goes through `t()` with a key in `frontend/src/i18n/locales/de.ts`, translated in the other locale files.
Documents (invoices, offers: `DocumentView`, the backend PDFs and e-invoices) and emails are for the shop's clients or are sent by the backend: they stay German and do not use the translations.
Numbers and prices keep the German format in every language, as they are shared with the documents.

Every page must also be usable on a phone; the reference phone is the iPhone SE (375 px wide, Playwright's `iPhone SE (3rd gen)`), and pages must not overflow at the 320 px of the first iPhone SE.
On smaller screens, change the layout instead of hiding information.
A table column that does not fit is hidden with `columnFrom` (`frontend/src/utils/responsiveColumns.ts`) and its value is shown below the main value of the row with `StackedValue` and the same breakpoint; tables use `fitOnPhoneSx` for their cells.
Check phone layouts with e2e tests at these widths (see `tests/e2e/tables.spec.ts`).

### Data model

**Client** — has many **Cars** (optional FK).
**Article** is inventory.
**Order** (Auftrag) — belongs to one **Car** and one **Client** and has many **OrderPositions** (headings or items).
Items can reference an **Article**, whose inventory follows the order on save, update and delete.
**Document** (invoice or offer) is a snapshot of an order with its own **DocumentPositions**; it keeps only the order id, without a foreign key.

The users do not maintain the order status: orders stay "in progress" after they are done.
Do not base features on it; derive the state of an order from other data instead (e.g. whether an invoice exists for it).
Only "cancelled" is set on purpose, so leaving out cancelled orders is fine.

Dates are stored as strings in SQLite (no native Date type):

- Calendar dates (e.g. `orderDate`, `inspectionDate`) are ISO dates (`YYYY-MM-DD`) with a year between 1900 and 2100, validated with `@IsIsoDate()` from `backend/src/common/class-validators.ts`.
  Frontend date pickers use the same range via `MIN_DATE` and `MAX_DATE` from `frontend/src/utils/dates.ts`.
- Points in time (e.g. `createdAt`, `updatedAt`) are Prisma `DateTime` columns, stored as UTC text in the format Prisma writes (`YYYY-MM-DDTHH:MM:SS.SSS+00:00`).
  Raw SQL that writes timestamps must use that format too (e.g. `strftime('%Y-%m-%dT%H:%M:%f+00:00', 'now')`), because SQLite compares them as plain text.

### Database migrations

See `backend/README.md` for the workflow.

- Schema changes go through `make db-create-migration` (Prisma migrate) and are committed as `backend/prisma/migrations/<timestamp>_<name>/migration.sql`.
- Never edit a migration that is already on `main`; add a new one instead.
- Data backfills that belong to a schema change go into the same `migration.sql`.
- A migration that changes data gets a spec in `backend/test/` built on `MigrationTestDatabase` (`backend/test/migration-helpers.ts`).
- Data-only fixes (e.g. production typos) are hand-written migrations that only apply while the wrong value is still stored.
- Production cannot run the Prisma CLI and applies migrations with `backend/scripts/1970-01-01-migrate.js`, so migrations must stay plain SQL.

### API conventions

- Base path: `/api/`
- List endpoints support `page` (1-based), `limit` (default 10, max 100), and `search` query params
- Updates are `PATCH` requests: a missing field stays unchanged, `null` clears it.
  Frontend forms therefore send an emptied optional field as `null`, never leave it out.
- Article ids are user-defined (part numbers may contain `/`), so encode them with `encodeURIComponent` in URLs; they cannot change after creation, because order positions refer to them by value.
- Never let a `GET` endpoint change data.

### CI (GitHub Actions)

Jobs install npm dependencies through the composite action `.github/actions/install-dependencies`, which caches `node_modules`.
The `deploy` job deliberately does not use it: production builds always start from a fresh `npm ci`.

### Environment

- Dev DB: `backend/dev.db`, Test DB: `backend/test.db`
- Dev env file: `backend/.env.development`; test env: `backend/.env.test`
- Dev log file: `backend/car-repair-dev.log`, written by `make start-be`
- Default local credentials: `user` / `local` (workshop), `admin` / `local` (administration)

## Code conventions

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
German is only used where it is directly displayed to the end user: the texts of the web interface in the locale files of `frontend/src/i18n/` (e.g. button labels, column headers, form labels, error messages shown on screen), and the documents and emails, which are not translated.

### Error handling

Keep try-catch blocks as small as possible — only the operations that can actually throw should be inside.
This makes error attribution clear and avoids the anti-pattern of thoughtless global try-catch sections with generic handling.

### Data validation

Data already in the database should be considered correct.
SQLite's column types are loose, so where that is not enough we rely on backend validation at write time instead.
If we find a case where stored data needs to be correct but the write path lacks validation for it, add the missing validation there (DTOs with `class-validator`) rather than re-checking or type-guarding the value every time it is read.

## AI Agent instructions

- **IMPORTANT: Only deploy when the user directly requests it.**
  Without a direct request, do not start the `deploy` GitHub Actions workflow and do not run the `deploy-*` Makefile targets, the targets in `deployment-car-repair/Makefile`, `scp` or `rsync` transfers, or SSH commands targeting the production machine.
  A request covers only the deployment it asks for, not later ones.

- **IMPORTANT: Never write to production without the user's explicit request and approval.**
  This covers the data of the live app in every way to change it: the web interface in a browser, the API, the MCP tools, SQL and scripts.
  Write access of a connection or login is not an approval.
  An approval covers only the change it was given for, not later ones; reading (e.g. logs and read-only SQL) is fine.

- Plans should not include manual testing steps.
  Verification sections should only reference automated tests (unit, e2e).

- For visual changes, show the user a before and after comparison (e.g. screenshots of the same page at the same size, before and after the change).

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

- **Treat every endpoint as exposed to the internet, over plain HTTP.**
  The router forwards port 80 to the app, which is opened by domain name and by IP address; HTTPS is optional and the server never redirects requests by IP address to it, only the login page forwards to the domain if that works.
  Scanners hit the app constantly (see `blockScannersMiddleware` and `BLOCK_NON_BROWSERS`).
  Do not use browser APIs that require a secure context (e.g. `crypto.randomUUID`, `navigator.clipboard`, Web Bluetooth).
  Use plain alternatives instead (e.g. a module-level counter or `Math.random()`-based ID for local keys).

- **The local setup must work on macOS and on Linux, including WSL on Windows** (see "Operating systems" in `DEVELOPMENT.md`).
  Do not hard-code absolute paths of tools or files (e.g. `/usr/bin/curl`, `/tmp/...`); put local files in the package folder and add them to `.gitignore`.
  Spawn Node.js with `process.execPath`, not `'node'`.
  `package.json` scripts must also run in `cmd.exe`, which npm uses on Windows: no Unix commands (e.g. `rm`) and no `VAR=value command`; use the `Makefile` instead.
  Never override `PATH` as a make variable (e.g. `make foo PATH=bar`): make passes it to the recipes as their search path.

- **Backend scripts (`backend/scripts/`) must be plain `.js` files using only Node.js built-ins.**
  The production machine (Raspberry Pi ARMv7) compiles native addons only very slowly and `prisma generate` fails there.
  Use `node:sqlite` for database access and run them with `node scripts/foo.js`.

- **Node.js stays on version 22** (see "Node.js version" in `deployment-car-repair/README.md`).
  The production machine is a 32-bit Raspberry Pi that cannot be replaced, and later Node.js versions have no official ARMv7 builds.
  `.tool-versions` holds the exact version; `engines` with `engine-strict=true` makes npm refuse other versions.
  If a dependency needs a newer Node.js 22 release, raise `.tool-versions` within 22.
  npm stays on version 10, bundled with Node.js 22: do not update it separately, and generate lockfiles with the npm of `.tool-versions`.
  Production may run an older Node.js 22 release, so do not use language or API features newer than what Node.js 22 offers, and do not change the Node.js paths in `deployment-car-repair/`.

- **Native backend production dependencies need a prebuilt ARMv7 binary for Node 22.**
  Without one, the production machine compiles the addon from source on install, which takes around 25 minutes for better-sqlite3.
  Before updating such a package, check that its release ships a `linux-arm` prebuild for Node ABI 127.
  `better-sqlite3` is therefore pinned to 12.x with `overrides` in `backend/package.json`, checked by `backend/src/prisma/better-sqlite3-version.spec.ts`.
