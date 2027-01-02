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

**Date:** 2026-12-16 (the roles are replaced by the permissions of ADR-014)

**Decision:** Keep the logins in the backend's environment and give each a fixed role: `user` (the workshop) and `administration` (maintaining the app, with the debug tools).

**Context:** The app has a handful of known users, so a user table with an administration UI would add more than it helps.

**Consequences:** A new person or tool needs a new environment variable pair and a restart, not a database change.

## ADR-003: fail2ban instead of a login limit in the app

**Date:** 2026-12-17

**Decision:** fail2ban on the production machine blocks IP addresses in the firewall after too many failed logins, to the app and over SSH, and the app has no sign-in limit of its own.

**Context:** The app and SSH are reachable from the internet.
The former sign-in limit of the app (`@nestjs/throttler`) kept its count in memory, never blocked an address for longer, and could not protect SSH.

**Consequences:** The fail2ban filter parses the request log, so a change of its format needs a change of the filter.
Nothing may shorten or replace the log, because fail2ban would count its old failures again (see ADR-005).

## ADR-004: Translatable web interface, German documents

**Date:** 2026-12-20

**Decision:** Prepare the web interface for translation with i18next and `react-i18next`, with German and English texts, and keep everything the shop's clients receive in German: invoices and offers (in the browser, as PDF and as e-invoice) and emails.
For now the web interface is fixed to German; the language cannot be chosen yet.

**Context:** The app was German only.
People who work with the web interface may prefer another language, but invoices and offers follow German law and conventions, and their texts are shared between the browser view and the backend's PDFs.

**Consequences:** The texts of the web interface live in `frontend/src/i18n/locales/`, with German as the reference that TypeScript checks every key against.
Numbers and prices keep the German format in every language, because the number inputs parse it and the documents share it; dates follow the language (British formats for English).

## ADR-005: Production log rotated by the app

**Date:** 2026-12-23

**Decision:** The app rotates its log itself, by copying it to `app.log.1` and emptying it, instead of leaving it to logrotate.

**Context:** fail2ban reads a log again from the start, and counts its old failures as new ones, when the file is replaced or shortened to a part of its content.
The app already had a nightly task for this, and logrotate would need its own setup as root on the server.

**Consequences:** Lines written during the rotation can be lost, and up to about two rotations of history are kept, except for errors, which are kept longer.

## ADR-006: One data folder for the environment, the database and the log

**Date:** 2026-12-25

**Decision:** The `.env`, the database and the log (see ADR-005) of the production app are in `~/apps/data/car-repair/`, which deployments and reverts do not swap.
An upgrade with migrations still runs them on a copy, which only replaces the database once it is checked; a revert brings the old database back only in that case.

**Context:** Every upgrade copied the `.env` and the database from the live app folder into the new one, and a revert went back to the old copies.
So a revert lost all data entered since the upgrade, even if the upgrade did not change the database, and also undid changes of the `.env`.

**Consequences:** `pm2.config.js` passes the paths to the app, so also versions from before the data folder run with it after a revert.
Versions from before it can no longer be deployed with their own deployment scripts.
The certificates and the database backups stay in their own folders: deployments never swapped them, and certbot and the `.env` refer to the certificates by path.

## ADR-007: Drafts of new entries in the browser

**Date:** 2026-12-26

**Decision:** Unsaved entries of new orders, clients and cars are kept as drafts in the browser, not in the database.
Existing entries have no drafts.

**Context:** Drafts in the database would need their own tables or optional required fields.
Existing entries can be saved at any time, and a draft of them could overwrite newer changes.

**Consequences:** A draft cannot be continued on another device or under another address of the app.

## ADR-008: Numbers of deleted documents are used again

**Date:** 2026-12-28

**Decision:** A new invoice or offer gets the first free number of its month, so the number of a deleted document is used again.

**Context:** This is agreed with the shop: a deleted document leaves no gap in the numbers of the month.

## ADR-009: Remote MCP server with its own OAuth login for AI assistants

**Date:** 2026-12-29

**Decision:** AI assistants access the data through an MCP endpoint in the backend, and the app is its own OAuth server.

**Context:** Users without technical knowledge should be able to use an assistant, not only Claude.
A Claude desktop extension would only work in Claude and has to be installed on every computer.
An OpenAPI file with credentials would show the password to the assistant.
A login service of another provider would need user accounts there, next to those in the environment (see ADR-002).

## ADR-010: AI assistants change data only if the user allows it, and never delete

**Date:** 2026-12-30 (ADR-017 adds an exception for deleting)

**Decision:** The user chooses between "read" and "read and change" when connecting an assistant, with "read" as the default.
Assistants with write access create and change clients, cars, orders and articles, and create offers and invoices, but cannot delete anything except positions of an order.

**Context:** An assistant can misunderstand the user or follow instructions hidden in the data.
Wrong entries can be corrected or deleted in the web interface, while deletions cannot be undone.

**Consequences:** An assistant has to name the positions of an order that it removes, because it may leave some out by mistake.
To change the access of an assistant, the user connects it again.
The log names the changed record and fields, but not the values, because these are personal data.

## ADR-011: Separate accesses for coding assistants and chat assistants

**Date:** 2026-12-30 (replaced by ADR-013)

**Decision:** There are two accesses for AI, each for its own use:

- The diagnostics user (`DIAGNOSTICS_*`) is for coding assistants with a shell, such as Claude Code, and for developers.
  They investigate problems of the app with it: it reads the logs and the database through the API, and changes nothing (see ADR-012).
- MCP (see ADR-009 and ADR-010) is for the users of the app, who work with an assistant in a chat, such as the Claude app.
  It offers tools for the daily work, acts with the login of the user, and can also change data if the user allows it.

**Context:** A coding assistant can send any request with `curl` and needs the logs and SQL queries to find a problem.
A chat has no shell, so it needs ready-made tools, and its users need neither logs nor SQL.

**Consequences:** Debug tools are added to the API for the diagnostics user, not as MCP tools; tools for the daily work are added to MCP.
The separation is about the intended use: Claude Code can connect over MCP too, e.g. to try out the tools.

## ADR-012: The diagnostics user gets only what MCP does not offer

**Date:** 2026-12-31 (replaced by ADR-013)

**Decision:** The diagnostics user may only call the endpoints that name its role: the debug endpoints, which MCP does not offer.
All other endpoints are closed to it, and it can no longer connect AI assistants.
It was called "read-only user" before, its role `readonly` and its variables `READONLY_*`; they are now named after its purpose, `diagnostics` and `DIAGNOSTICS_*`.

**Context:** The login could read all data of the shop through the API, which assistants now get over MCP, with the access of the user who connected them.
Two ways to the same data are harder to control, and an endpoint was open to the login unless someone remembered to close it.

**Consequences:** A new endpoint is closed to the diagnostics user until it names the role.
SQL queries can still read every table, because problems of the data cannot be found without them, so this is no protection of the data from someone who knows the password.
The old variables are ignored: the app starts with them, but without the diagnostics user.
Login cookies with the old role are rejected.

## ADR-013: Logs and SQL queries over MCP instead of a diagnostics user

**Date:** 2027-01-01

**Decision:** There is no diagnostics user anymore, and no Basic auth, which only that user had.
AI assistants that the administration connected can read the logs and run read-only SQL queries with the MCP tools `read_logs` and `query_database`.
The fail2ban status and the database overview stay on the debug page only.

**Context:** Coding assistants can connect over MCP like chat assistants, so a second access for them was one more password to protect.
An assistant over MCP gets its own access instead of a password, which the administration can end at any time, and the log names the assistant for each call.

**Consequences:** SQL queries are only for ad hoc questions, such as a one-off report or a problem in the data, never for the daily work, as the tables do not show the rules of the business; the description of the tool tells the assistant so.
The logs contain text that strangers chose, such as the addresses of their requests, which could try to instruct the assistant, so an assistant for investigating problems is best connected only for reading.
The `DIAGNOSTICS_*` variables are ignored, and login cookies with the old role are rejected.

## ADR-014: Permissions instead of roles

**Date:** 2027-01-02

**Decision:** Each login has a list of permissions instead of a role: `data:edit`, `data:delete` and `debug`.
Requests that change data need one of them by default, without a decorator on the endpoint.

**Context:** A further user with slightly different access would have needed a new role at every endpoint, and endpoints were open to every role unless someone remembered to limit them.

**Consequences:** A login with other access only needs another list.
Every login may still look at all data of the shop: hiding a part of it, such as prices, needs more than a permission at an endpoint, as the same data is in orders, documents, PDFs and the tools of AI assistants.

## ADR-015: Instructions for AI assistants depend on the login, skills only for a single person

**Date:** 2027-01-02

**Decision:** The app sends the instructions for AI assistants itself (`backend/src/mcp/mcp-instructions.ts`).
The business rules go to every assistant, the working style of the workshop and the guidance it needs only to those of logins without the permission `debug` (see ADR-014), which is the workshop login.
If a person needs instructions that are personal, or too detailed for this file, they get a skill: a text file that we send them after every change and that they put into the settings of their own assistant.
Skills without personal data are stored in this repository, in `docs/skills/`; those with personal data in a private repository.

**Context:** The users in the workshop have no GitHub account and no technical knowledge, so they should not have to install or update anything.
The app cannot tell apart the people who share a login (see ADR-002).
This repository is public, and a gist is no alternative for personal data: anyone with the link can read a "secret" one.

**Consequences:** Everyone with the workshop login gets the same working style, so it must fit all of them and must not contain personal data.
A skill is only as current as the last file that the person put in.

## ADR-016: Only one invoice for an order

**Date:** 2027-01-02

**Decision:** The API refuses a second invoice for an order, for users and AI assistants alike.
To replace an invoice, it is deleted first.
Offers are not limited.

**Context:** Some old orders have two invoices, none of them on purpose: they are duplicates, or corrections whose first version was never deleted.
Cleaning them up is not worth the effort, and a unique index on all invoices would fail because of them.
All documents are created through the API, so its check is enough.

**Consequences:** Partial invoices need an order each.

## ADR-017: AI assistants can delete what they created in the same chat

**Date:** 2027-01-02

**Decision:** The tools that create a record also return a key for deleting it.
With this key, the same connection can delete the record for an hour, if the user may delete and no other record uses it.

**Context:** An assistant that noticed its own mistake, such as a duplicate or a wrong invoice, had to send the user to the web interface.
The server cannot tell the chats of an assistant apart: it only sees the connection, which all chats share for weeks.

**Consequences:** Only the chat that created the record has seen the key, as no other tool returns it.
This is no proof of the chat: the key also works where the assistant or the user takes it, e.g. into a copy of the chat.
The connection and the hour limit that.
The key is a signature of the connection, the record and the time it was created, so nothing is stored and it does not work for a later record with the same id.
An assistant that lost the key, e.g. because a long chat was summarized, has to ask the user again.
A deleted invoice frees its number (see ADR-008), so the assistant is told to ask whether the client has it already.
Assistants that were connected with write access before can do this too.
