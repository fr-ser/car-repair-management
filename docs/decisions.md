# Architecture Decision Records

## ADR-001: npm instead of yarn

**Date:** 2026-04-11

**Decision:** Use npm as the package manager for all three packages (root, backend, frontend).

**Context:** The project originally used yarn v1.
The production server (Raspberry Pi ARMv7) runs `yarn install` during deployment, and the linking step consistently took 10+ minutes due to yarn v1's parallel filesystem writes on the Pi's SD card storage.

**Consequences:** `npm ci` replaced `yarn install --production --frozen-lockfile` in the deployment script.
npm performs sequential writes during linking, which is significantly faster on SD-card-backed storage.
`package-lock.json` files replace `yarn.lock` files in each package directory.
The deployment script only runs `npm ci` when the lockfile has changed; code-only deploys skip the install entirely via a hardlinked `node_modules` copy.

## ADR-002: Fixed user roles from the environment

**Date:** 2026-12-16

**Decision:** Keep the logins in the backend's environment and give each a fixed role: `user` (the workshop), `administration` (maintaining the app, with the debug tools) and `readonly` (API access for AI assistants).
The debug endpoints `/api/logs`, `/api/sql` and `/api/database-overview` are only open to `administration` and `readonly`, and only `administration` sees the debug page in the browser.

**Context:** The debug page used to be hidden behind a double click on the title, but the workshop login could still open it and call its endpoints.
The app has a handful of known users, so a user table with an administration UI would add more than it helps.

**Consequences:** A new person or tool needs a new environment variable pair and a restart, not a database change.
Roles are checked with `@Roles(...)` and the global `RolesGuard`, next to the `ReadOnlyGuard`.
Login tokens issued before the roles count as the workshop user.
The `READONLY_*` variables keep their names, although the login is now meant for AI assistants.
