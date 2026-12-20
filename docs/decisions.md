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

## ADR-003: fail2ban instead of a login limit in the app

**Date:** 2026-12-17

**Decision:** fail2ban on the production machine blocks IP addresses in the firewall after too many failed logins, to the app and over SSH, and the app drops its own sign-in limit (`@nestjs/throttler`, `LOGIN_THROTTLE_LIMIT_PER_MINUTE`).

**Context:** The app and SSH are reachable from the internet.
The throttler only limited sign-ins per minute, kept its count in memory (lost on every restart) and never blocked an address for longer, and nothing protected SSH.
scaffolding-management already runs fail2ban with the same setup.

**Consequences:** The request log marks rejected usernames and passwords with the user `invalid-credentials`, which the fail2ban filter matches; expired login cookies are logged as `invalid-token` and do not count.
Two more jails block scanners (`[scanner]` request lines) and, more leniently, other tools rejected for lacking browser headers (`[non-browser]`), which made up almost all rejected requests while no bot tried to log in.
A failed sign-in now answers `401` instead of `403`.
The configuration lives in `deployment-car-repair/fail2ban/` and every deployment applies it; the ports of the app are only set on the production machine.
The app runs `fail2ban-client` with `sudo -n` to show the jails and bans on the debug page.

## ADR-004: Translated web interface, German documents

**Date:** 2026-12-20

**Decision:** Translate the web interface with i18next and `react-i18next`, in German (the default) and English, and keep everything the shop's clients receive in German: invoices and offers (in the browser, as PDF and as e-invoice) and emails.

**Context:** The app was German only.
People who work with the web interface may prefer another language, but invoices and offers follow German law and conventions, and their texts are shared between the browser view and the backend's PDFs.

**Consequences:** The texts of the web interface live in `frontend/src/i18n/locales/`, with German as the reference that TypeScript checks every key against.
The language is chosen in the browser and kept in its `localStorage`, so it needs no backend change and every device keeps its own choice.
Numbers and prices keep the German format in every language, because the number inputs parse it and the documents share it; dates follow the language (British formats for English).
