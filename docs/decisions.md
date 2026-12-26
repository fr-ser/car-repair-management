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

## ADR-004: Translatable web interface, German documents

**Date:** 2026-12-20

**Decision:** Prepare the web interface for translation with i18next and `react-i18next`, with German and English texts, and keep everything the shop's clients receive in German: invoices and offers (in the browser, as PDF and as e-invoice) and emails.
For now the web interface is fixed to German; the language cannot be chosen yet.

**Context:** The app was German only.
People who work with the web interface may prefer another language, but invoices and offers follow German law and conventions, and their texts are shared between the browser view and the backend's PDFs.

**Consequences:** The texts of the web interface live in `frontend/src/i18n/locales/`, with German as the reference that TypeScript checks every key against.
Numbers and prices keep the German format in every language, because the number inputs parse it and the documents share it; dates follow the language (British formats for English).

## ADR-005: Production log outside the app folders, rotated by the app

**Date:** 2026-12-23

**Decision:** The production log is in `~/apps/logs/car-repair/`, which no deployment touches, and the app rotates it by copying it to `app.log.1` and emptying it.

**Context:** fail2ban reads a log again from the start, and counts its old failures as new ones, when the file is replaced or shortened to a part of its content.
The app shortened the log every night and every deployment copied it into a new app folder, so failed logins spread over several days could ban a user.

**Consequences:** The log path is set in one place for PM2 and the app (`pm2.config.js`) and repeated in the fail2ban jails, which a test checks.
The app rotates the log itself instead of leaving it to logrotate: it already had a nightly task for this, and logrotate would need its own setup as root on the server.
Lines written during the rotation can be lost, and up to about two rotations of history are kept.
Only the errors are kept for longer: the rotation moves them to `app.log.errors` before it replaces `app.log.1`, so each line is in one file and reading the files in order gives the whole log.

## ADR-006: One data folder for the environment, the database and the log

**Date:** 2026-12-25

**Decision:** The `.env`, the database and the log of the production app are in `~/apps/data/car-repair/`, which deployments and reverts do not swap.
An upgrade with migrations still runs them on a copy, which only replaces the database once it is checked; a revert brings the old database back only in that case.

**Context:** Every upgrade copied the `.env` and the database from the live app folder into the new one, and a revert went back to the old copies.
So a revert lost all data entered since the upgrade, even if the upgrade did not change the database, and also undid changes of the `.env`.
The log already had a folder of its own (ADR-005), whose path changes to `logs/` in the data folder.

**Consequences:** `pm2.config.js` passes the paths to the app, so also versions from before the data folder run with it after a revert.
Versions from before it can no longer be deployed with their own deployment scripts.
The certificates and the database backups stay in their own folders: deployments never swapped them, and certbot and the `.env` refer to the certificates by path.

## ADR-007: Drafts of new entries in the browser

**Date:** 2026-12-26

**Decision:** Unsaved entries of new orders, clients and cars are kept in the local storage of the browser, one per type and user, and are offered when the form for a new entry is opened again.

**Context:** Entering an order can take more than half an hour, and an expired login, the back button or a closed browser lost everything entered before the first save.
Drafts in the database would need their own tables or optional required fields, and would have to be cleaned up.

**Consequences:** A draft cannot be continued on another device or under another address of the app.
Only the latest draft is kept, so starting another entry overwrites an older one.
Existing entries have no drafts: they can be saved at any time, and a draft could overwrite newer changes of someone else.
Drafts can contain data of clients, so they expire after 3 days.
