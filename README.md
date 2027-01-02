# Car Repair Management

An application to manage a small car repair shop.
It replaces an older application and runs on a Raspberry Pi in the shop, reachable through the browser.

## Features

- Clients and their cars, including vehicle details and service dates
- Articles (inventory), whose stock follows the orders that use them
- Orders with their positions
- Unsaved entries of a new order, client or car are kept in the browser and offered when the form is opened again
- Invoices and offers as PDF, invoices also as ZUGFeRD e-invoices
- Daily tasks: database and document backups to Dropbox, and emails about the TÜV inspections due this month
- AI assistants such as Claude can read the data [over MCP](deployment-car-repair/README.md#ai-assistants-over-mcp), and also change it if the user who connects them allows that
- [Logins and permissions](#logins-and-permissions) for the workshop and the administration

## Quick start

With Node.js 22 and Make installed (see [DEVELOPMENT.md](DEVELOPMENT.md#prerequisites)):

```bash
make install-all
cd backend && make db-init && cd ..
make start-be   # in one terminal
make start-fe   # in another terminal
```

Then open http://localhost:5173 and log in as `user` (the workshop) or `admin` (the administration), both with the password `local`.

## Logins and permissions

There is no user table: every login is a username and password in the backend's environment.
Whoever is signed in has to sign in again when their password changes, and has no access any more when their login is removed, as soon as the backend has restarted.

| Login          | Environment variables                                | For                                 | May                                                            |
| -------------- | ---------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| User           | `USERNAME`, `PASSWORD` (required)                    | the workshop                        | use the whole app, except the debug tools                      |
| Administration | `ADMINISTRATION_USERNAME`, `ADMINISTRATION_PASSWORD` | whoever maintains the app           | everything the user may, plus the debug page and its endpoints |

Each login has a list of permissions: changing data (`data:edit`), deleting (`data:delete`) and the debug tools (`debug`); looking at the data needs none.
See [Adding a login](backend/README.md#adding-a-login) for a further user with the same or other permissions.

The administration user is optional; it needs both of its variables, and the usernames must differ.
Developers and coding assistants, such as Claude Code, investigate problems of the app with an [AI assistant over MCP](deployment-car-repair/README.md#ai-assistants-over-mcp) that is connected with the administration login.

## Documentation

- [DEVELOPMENT.md](DEVELOPMENT.md): setup, operating systems, running, testing and building
- [backend/README.md](backend/README.md): database migrations, the Dropbox integration and authentication
- [frontend/README.md](frontend/README.md): drafts of new entries and translations
- [deployment-car-repair/README.md](deployment-car-repair/README.md): production machine, deployment and operations
- [docs/decisions.md](docs/decisions.md): architecture decisions
