# Car Repair Management

This is an application to manage a small car repair shop.

## Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/) 22, in the version from `.tool-versions` (recommended via [asdf](https://asdf-vm.com), which picks it up automatically)
- [Make](https://www.gnu.org/software/make/)

Newer major versions of Node.js are not supported, because the production machine cannot run them (see [`deployment-car-repair/README.md`](deployment-car-repair/README.md#nodejs-version)).
The `engines` field of each `package.json`, together with `engine-strict=true` in its `.npmrc`, makes `npm install` fail on any other Node.js version.

---

## Project Structure

```txt
.
├── backend/      # Backend service (API, database, etc.)
│   ├── src/      # Backend source code
│   └── Makefile  # Backend-specific commands
├── frontend/     # Frontend service (UI application)
│   └── src/      # Frontend source code
├── Makefile      # Top-level commands (orchestrates backend & frontend)
└── README.md     # This file
```

---

## Makefile Help

You can always see available commands by running:

```bash
make help
```

---

## Installation

Install all dependencies for backend and frontend, including the Chromium build used by the Playwright e2e tests:

```bash
make install-all
```

Run it again after an update of `@playwright/test`, since every Playwright version expects its own browser build.

---

## Running the Project

Run the following commands in separate terminals:

- Start backend: `make start-be`
- Start frontend: `make start-fe`

On first run, also initialise the local development database:

```bash
cd backend && make db-init
```

This creates a seeded database with a default user:

- local user: `admin`
- local password: `local`

## Build for Production

Build backend and frontend assets:

```bash
make build-all
```

---

## Testing

Run tests across the entire project: `make test-all`

In order to run e2e tests with a UI use: `make test-e2e-dev`

---

## Dropbox Integration

See [backend/README.md](backend/README.md#dropbox-integration) for setup instructions.

---

## Architecture Decision Records

### ADR-001: npm instead of yarn

**Date:** 2026-04-11

**Decision:** Use npm as the package manager for all three packages (root, backend, frontend).

**Context:** The project originally used yarn v1.
The production server (Raspberry Pi ARMv7) runs `yarn install` during deployment, and the linking step consistently took 10+ minutes due to yarn v1's parallel filesystem writes on the Pi's SD card storage.

**Consequences:** `npm ci` replaced `yarn install --production --frozen-lockfile` in the deployment script.
npm performs sequential writes during linking, which is significantly faster on SD-card-backed storage.
`package-lock.json` files replace `yarn.lock` files in each package directory.
The deployment script only runs `npm ci` when the lockfile has changed; code-only deploys skip the install entirely via a hardlinked `node_modules` copy.
