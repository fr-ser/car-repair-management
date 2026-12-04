# Deployment

## Environment

When the environment files need to be updated it has to be done in two places:

- `frontend/.env.production` - build time
  - Vite reads the `VITE_*` variables from this file and bakes them into the frontend bundle.
  - Local deployments need it inside the repository before building.
  - CI deployments write it from the `FRONTEND_ENV_PRODUCTION` secret of the `production` GitHub environment (paste the full file content there).
  - There is no `backend/.env.production`: the backend build does not read any env file.

- `.env` - remote
  - This needs to be done on the remote before restarting the backend.
  - Make sure `STATIC_FILE_ROOT=dist/static` is set in the remote `.env`.
  - Each upgrade carries it over from the previous install.

## Release via CI

The `deploy` workflow (`.github/workflows/deploy.yml`) is started manually from the GitHub Actions tab.
Choose one of these actions:

- `deploy` - run all tests, build, upload, and activate the new version (causes brief downtime)
- `upload` - run all tests, build, and upload without activating
- `upgrade` - activate the previously uploaded version (causes brief downtime)
- `revert` - roll back to the previous version (causes brief downtime)
- `dry-run` - build, check SSH access, and list which files an upload would change compared to the live version (changes nothing)

All actions except `dry-run` only run on `main`.
Pull requests that change the deployment (`deploy.yml`, `Makefile`, `deployment-car-repair/`) run a `dry-run` automatically.
Locally, the same check is available as `make deploy-dry-run` after `make build-all`.

The dry-run on pull requests also needs the `production` environment's secrets, so do not restrict the environment's deployment branches to `main` (the workflow enforces that itself).
Use "required reviewers" on the environment instead to approve every run.

It needs these secrets in the `production` GitHub environment:

| Secret                    | Content                                                         |
| ------------------------- | --------------------------------------------------------------- |
| `SSH_PRIVATE_KEY`         | Private key of a dedicated deploy key (see below)               |
| `SSH_KNOWN_HOSTS`         | Output of `ssh-keyscan -p $SSH_PORT $SSH_ADDRESS`               |
| `SSH_ADDRESS`             | Address of the production machine                               |
| `SSH_PORT`                | SSH port of the production machine                              |
| `SSH_USER`                | SSH user on the production machine                              |
| `FRONTEND_ENV_PRODUCTION` | Full content of `frontend/.env.production`                      |

The `FRONTEND_ENV_PRODUCTION` secret also serves as a backup of the local file.
Each secret is only passed to the single step that needs it, so dependency install scripts and the build never see the SSH details.
The connection details are written to `~/.ssh/config` as the host alias `production`, and the Makefile connects via `SSH_HOST=production`, so they never appear in env vars or command logs.
The `VITE_*` values still end up in the frontend bundle, which every browser that opens the app downloads.

Create the deploy key with `ssh-keygen -t ed25519 -C github-deploy -f github-deploy -N ''`.
Add `github-deploy.pub` to `~/.ssh/authorized_keys` on the production machine, prefixed with `no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty `.
Store the content of `github-deploy` in the `SSH_PRIVATE_KEY` secret and delete the local copy.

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
