# Development

## Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/) 22, in the version from `.tool-versions` (recommended via [asdf](https://asdf-vm.com), which picks it up automatically)
- [Make](https://www.gnu.org/software/make/)

Newer major versions of Node.js are not supported, because the production machine cannot run them (see [`deployment-car-repair/README.md`](deployment-car-repair/README.md#nodejs-version)).
The `engines` field of each `package.json`, together with `engine-strict=true` in its `.npmrc`, makes `npm install` fail on any other Node.js version.

### Operating systems

The project is developed on macOS and Linux.
macOS works with its preinstalled `make` and shell tools.
Its file system ignores the case of file names, so an import whose case does not match the file name works locally but fails in CI on Linux.

On Windows, use [WSL 2](https://learn.microsoft.com/windows/wsl/install), not Windows itself: the Makefiles and scripts need a POSIX shell, the deployment needs `rsync`, and Windows sets its own `USERNAME` variable, which takes precedence over the login name in the `.env` files.

In WSL:

- Clone the repository with WSL's `git` into the Linux file system (e.g. `~/code/`), not under `/mnt/c/`.
  There, file changes do not reach the watchers of `make start-be` and `make start-fe`, and `npm install` is much slower.
- Install Node.js inside WSL, as described above.
  Do not use the Windows Node.js, which WSL also finds on the `PATH`: it installs Windows builds of native packages (e.g. `better-sqlite3`), which do not load in Linux.
- After `make install-all`, install the system libraries that Chromium needs for the e2e tests once: `sudo npx playwright install-deps chromium`.
  The same applies to other Linux machines.
- Do not share `node_modules` between Windows and WSL: some dependencies install platform-specific binaries.
- If the browser on Windows cannot reach the frontend, start it with `cd frontend && npm run dev -- --host`.
- `make test-e2e-dev` opens a window, which needs WSLg (Windows 11); without it see [Testing](#testing).

The repository's `.gitattributes` checks out text files with LF line endings on every platform.
A clone made before that rule existed, with Git for Windows and its default `core.autocrlf=true`, may still have CRLF line endings; clone it again.

## Project structure

```txt
.
├── backend/                # Backend service (API, database, etc.)
│   ├── src/                # Backend source code
│   └── Makefile            # Backend-specific commands
├── frontend/               # Frontend service (UI application)
│   └── src/                # Frontend source code
├── tests/e2e/              # Playwright e2e tests
├── deployment-car-repair/  # Scripts and docs for the production machine
├── docs/                   # Architecture decisions
└── Makefile                # Top-level commands (orchestrates backend & frontend)
```

`make help` lists the available commands, also in `backend/`.

## Installation

Install all dependencies for backend and frontend, including the Chromium build used by the Playwright e2e tests:

```bash
make install-all
```

Run it again after an update of `@playwright/test`, since every Playwright version expects its own browser build.

## Running the project

Run the following commands in separate terminals:

- Start backend: `make start-be`
- Start frontend: `make start-fe`

On first run, also initialise the local development database:

```bash
cd backend && make db-init
```

This creates a seeded database.
`backend/.env.development` defines a local login for each [user role](README.md#user-roles), all with the password `local`:

- `user`: the workshop
- `admin`: the administration, which also sees the debug page
- `diagnostics`: the diagnostics user, who can only use the debug endpoints and PDF files through the API

## Logging

The backend logs through Nest's `Logger`, so every line starts with the process ID, the timestamp in German time, the level and the context (e.g. `[HTTP]` for the request lines).
How to read and filter the production log is described in [Reading logs without SSH](deployment-car-repair/README.md#reading-logs-without-ssh).

### Device of the user

Each time the app loads in a browser, it sends the screen size, window size, pixel ratio and touch points to the backend, which logs them with the device type, OS and browser read from the user agent, and the full user agent:

```text
[Nest] 1234  - 2026-01-01T10:00:00.000+01:00     LOG [AuthController] Device of user: mobile, iOS 26.0, Safari 26.0, screen 375x667, window 375x548, pixel ratio 2, touch points 5, user agent "Mozilla/5.0 (iPhone; ..."
```

The app sends this once the user is signed in, so on a page load with a valid login and after each sign-in.
Navigating within the app logs nothing, so `/api/logs?grep=Device%20of` lists about one line per visit.
The backend also keeps the latest page load of each user in the `LastPageLoad` table, which the "Aktivität" tab of the debug page shows (see [Querying the database without SSH](deployment-car-repair/README.md#querying-the-database-without-ssh)).
The diagnostics user reports nothing, as it may not store data.
AI assistants load no pages, so the tab shows the latest use of the assistants of each user next to it.
Phones send a user agent without the model and often with a frozen OS version, so the sizes are the more reliable hint at the device.
iPads claim to be a Mac and are logged as tablets because of their touch screen.

## Build for production

Build backend and frontend assets:

```bash
make build-all
```

## Testing

Run tests across the entire project: `make test-all`

The e2e tests live in the root workspace:

- `make test-e2e` builds the app and runs them against a clean test database
- `make test-e2e-dev` runs them with a UI against the running development instance
  (on WSL without WSLg: `make test-e2e-dev PLAYWRIGHT_UI_ARGS=--ui-host=0.0.0.0`, then open the printed URL in a browser)
