# Deployment

## Environment

When the environment files need to be updated it has to be done in two places:

- `frontend/.env.production` - build time
  - Vite reads the `VITE_*` variables from this file and bakes them into the frontend bundle.
  - Local deployments need it inside the repository before building.
  - CI deployments write it from the `FRONTEND_ENV_PRODUCTION` secret of the `production` GitHub environment (paste the full file content there).

- `.env` - remote
  - This needs to be done on the remote before restarting the backend.
  - Make sure `STATIC_FILE_ROOT=dist/static` is set in the remote `.env`.
  - `READONLY_USERNAME` and `READONLY_PASSWORD` are optional and add a [read-only user](#read-only-api-access).
  - Each upgrade carries it over from the previous install.

## Release via CI

The `deploy` workflow (`.github/workflows/deploy.yml`) is started manually from the GitHub Actions tab and only runs on `main`.
Choose one of these actions:

- `deploy` - run all tests, build, upload, and activate the new version (causes brief downtime)
- `upload` - run all tests, build, and upload without activating
- `upgrade` - activate the previously uploaded version (causes brief downtime)
- `revert` - roll back to the previous version (causes brief downtime)

Restrict the `production` environment's deployment branches to `main`, so its secrets are only available to runs from `main`.

It needs these secrets in the `production` GitHub environment:

| Secret                    | Content                                                         |
| ------------------------- | --------------------------------------------------------------- |
| `SSH_PRIVATE_KEY`         | Private key of a dedicated deploy key (see below)               |
| `SSH_KNOWN_HOSTS`         | `known_hosts` entry of the production machine (see below)       |
| `SSH_ADDRESS`             | Address of the production machine                               |
| `SSH_PORT`                | SSH port of the production machine                              |
| `SSH_USER`                | SSH user on the production machine                              |
| `FRONTEND_ENV_PRODUCTION` | Full content of `frontend/.env.production`                      |

Each secret is only passed to the single step that needs it, so dependency install scripts and the build never see the SSH details.
The connection details are written to `~/.ssh/config` as the host alias `production`, and the Makefile connects via `SSH_HOST=production`, so they never appear in env vars or command logs.
The `VITE_*` values still end up in the frontend bundle, which every browser that opens the app downloads.

To set everything up, run these commands from the repository root with `SSH_ADDRESS`, `SSH_PORT`, and `SSH_USER` set and the [GitHub CLI](https://cli.github.com/) logged in:

```bash
# Create a dedicated deploy key
ssh-keygen -t ed25519 -C github-deploy -f github-deploy -N ''

# Authorize it on the production machine (without port forwarding or a terminal)
ssh -p "$SSH_PORT" "$SSH_USER@$SSH_ADDRESS" \
  "echo 'no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty $(cat github-deploy.pub)' >> ~/.ssh/authorized_keys"

# Store the secrets in the production environment
gh secret set SSH_PRIVATE_KEY --env production < github-deploy
ssh-keygen -F "[$SSH_ADDRESS]:$SSH_PORT" | grep -v '^#' | gh secret set SSH_KNOWN_HOSTS --env production
gh secret set SSH_ADDRESS --env production --body "$SSH_ADDRESS"
gh secret set SSH_PORT --env production --body "$SSH_PORT"
gh secret set SSH_USER --env production --body "$SSH_USER"
gh secret set FRONTEND_ENV_PRODUCTION --env production < frontend/.env.production

# The private key now only lives in GitHub
rm github-deploy github-deploy.pub
```

`SSH_KNOWN_HOSTS` is taken from your own `known_hosts`, so connect to the production machine once before running this.
To revoke the deploy key, remove its line from `~/.ssh/authorized_keys` on the production machine.

## Release from a local machine

To build, test, and upload a new version to the server:

```bash
make deploy-build
```

To activate the uploaded version on the server (causes brief downtime):

```bash
make deploy-upgrade
```

To roll back to the previous version on the server:

```bash
make deploy-revert
```

## Deployed version

Every build records its commit, branch, uncommitted changes, and build time in `dist/build-info.txt`.
`make deploy-read-version` prints it for the active version on the production machine and lists the commits on `main` that are not deployed yet.
On the production machine, the file is `~/apps/car-repair/dist/build-info.txt` (and `~/apps/next-car-repair/dist/build-info.txt` for an uploaded but not yet activated version).

## Database migrations

`make deploy-upload` uploads `backend/prisma/migrations/` next to the build.
`make deploy-upgrade` then applies them before the new version starts:

1. The running app is stopped, and `.env`, `production.db`, and `app.log` are copied into the new install.
2. `scripts/1970-01-01-migrate.js` applies all pending migrations to the copied `production.db`.
3. If a migration fails, the previous version is restarted with its untouched database and the upgrade aborts.
4. Otherwise the new install replaces the current one and is started.

The previous install, including its unmigrated `production.db`, is kept as `~/apps/backup-car-repair`.
`make deploy-revert` switches back to it, so data written after the upgrade is lost on revert.

The migration script refuses to run when:

- a migration applied to the database is missing from the new version (the database is newer than the code),
- an applied migration was modified after it was applied,
- a previous migration failed (restore the database from the backup first), or
- the database has tables but no migration history (it must be baselined manually).

## Running scripts remotely

Backend scripts (`backend/scripts/`) are included in every `make deploy-build` upload.
To push only the scripts without a full deploy:

```bash
make deploy-script
```

To execute a script, SSH into the machine and run it from `~/apps/car-repair/`:

```bash
make deploy-ssh
cd ~/apps/car-repair && yarn tsx scripts/<filename.ts> <args>
```

Example:

```bash
cd ~/apps/car-repair && yarn tsx scripts/fix-document-timestamps.ts --db ./production.db
```

## Scheduled tasks

Backup and notification jobs run inside the NestJS process via `@nestjs/schedule` — no external cron jobs are needed for application tasks.

## Reading logs without SSH

The application log (`app.log`, trimmed daily to the most recent ~670 KB) can be read through `GET /api/logs`.
It is a developer-facing endpoint without a page in the UI.
It uses the normal login, so the easiest way is to open the URL in a browser that is logged in to the app, e.g. on a phone.
The app has a hidden debug page (`/debug`) with a form for the filters below: double-click or double-tap the title "Web-Verwaltung v2" in the menu bar to show a "Debug" item in the navigation (do it again to hide it).

The endpoint returns plain text with color codes removed, and accepts these optional query params:

| Param        | Meaning                                                | Like         |
| ------------ | ------------------------------------------------------ | ------------ |
| `grep`       | only keep lines matching this regular expression       | `grep -E`    |
| `exclude`    | drop lines matching this regular expression            | `grep -v -E` |
| `ignoreCase` | `true` to match `grep` and `exclude` case-insensitively | `grep -i`    |
| `context`    | also keep this many lines before and after every match | `grep -C`    |
| `tail`       | only return the last N lines after filtering           | `tail -n`    |
| `download`   | `true` to save the result as a `.log` file             |              |

Examples (URL-encode special characters such as `|` as `%7C`):

```text
/api/logs?tail=200
/api/logs?grep=ERROR&context=10&download=true
/api/logs?grep=error%7Cwarn&ignoreCase=true&exclude=non-browser%7Cscanner
```

## Read-only API access

Setting `READONLY_USERNAME` and `READONLY_PASSWORD` in the remote `.env` adds a second login that can read all data but change nothing.
It may call every `GET` endpoint (including `/api/logs`) and gets `403` for anything that creates, changes or deletes data.
Restart the backend after changing the `.env`.

The login works like the normal one: sign in once, then send the returned cookie with every request.
Because production rejects requests that do not look like a browser, `curl` needs an `Accept-Language` header:

```bash
BASE=http://<address-of-the-app>
curl -c cookies.txt -H 'Accept-Language: de' -H 'Content-Type: application/json' \
  -d '{"userName": "<READONLY_USERNAME>", "password": "<READONLY_PASSWORD>"}' \
  "$BASE/api/auth/sign-in"
curl -b cookies.txt -H 'Accept-Language: de' "$BASE/api/clients?search=Meyer"
curl -b cookies.txt -H 'Accept-Language: de' "$BASE/api/logs?grep=ERROR&context=10"
```
