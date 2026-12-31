# Deployment

## Host setup

What the production machine needs to run the app, and how to set up a new one.
The app runs as the user `pi` on a Raspberry Pi with systemd, and all files are in `/home/pi/apps`.

### Required tools

| Tool                                 | Needed for                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| SSH server                           | Deployments connect with a key (see [Release via CI](#release-via-ci))                                                          |
| `rsync`                              | Uploads of a new version                                                                                                        |
| `make`                               | Upgrades, reverts and the other targets of `~/apps/deployment-car-repair/Makefile`                                              |
| `sudo` without a password            | The start after a reboot (see [Restart after a reboot](#restart-after-a-reboot)) and fail2ban (see [Permissions](#permissions)) |
| [nvm](https://github.com/nvm-sh/nvm) | Installing Node.js where the scripts expect it                                                                                  |
| Node.js                              | Running the app, in the version of `NODE_BIN` in [`Makefile`](./Makefile) (see [Node.js version](#nodejs-version))              |
| PM2                                  | Keeping the app running and starting it after a reboot                                                                          |
| certbot                              | The HTTPS certificate, optional (see [HTTPS](#https) for its setup)                                                             |
| fail2ban                             | Blocking failed logins (see [fail2ban](#fail2ban) for its setup)                                                                |

```bash
sudo apt-get install -y rsync make
# then install nvm as described in its README, and in a new SSH session:
nvm install <version of NODE_BIN in the Makefile>
nvm alias default <version of NODE_BIN in the Makefile>
npm install -g pm2
```

The app needs no cron jobs and no `logrotate`: it runs its [scheduled tasks](#scheduled-tasks) and rotates its log itself.

### First installation

An upgrade reuses files of the running version, so it fails on a machine without one.
The first version is therefore put in place by hand.

1. Install the required tools above.
   Certbot and fail2ban can wait until the app runs.
2. Let GitHub Actions connect to the machine: set up the deploy key and the `SSH_*` secrets (see [Release via CI](#release-via-ci)).
3. Run the `deploy` workflow with the action `upload`, or `make deploy-build` locally.
   It creates the [data folder](#data-folder) too.
4. Put these files on the machine:
   - `~/apps/data/car-repair/.env` (see [Environment](#environment)), with `USE_HTTPS=false` until there is a certificate
   - `~/apps/data/car-repair/production.db`, from a [backup on the old machine](#database-backups-on-the-server) or the folder `/backups/db` in Dropbox; without it, the next step creates an empty database
5. Activate the uploaded version and start it:

   ```bash
   mv ~/apps/next-car-repair ~/apps/car-repair
   cd ~/apps/car-repair && npm install --omit=dev --no-audit
   cd ~/apps/deployment-car-repair && make migrate check-database start-production ensure-boot-startup
   ```

6. Set up [HTTPS](#https) and [fail2ban](#fail2ban).

From then on, use the normal deployment.

## Environment

When the environment files need to be updated it has to be done in two places:

- `frontend/.env.production` - build time
  - Vite reads the `VITE_*` variables from this file and bakes them into the frontend bundle.
  - Local deployments need it inside the repository before building.
  - CI deployments write it from the `FRONTEND_ENV_PRODUCTION` secret of the `production` GitHub environment (paste the full file content there).

- `~/apps/data/car-repair/.env` - remote
  - This needs to be done on the remote before restarting the backend.
  - Make sure `STATIC_FILE_ROOT=dist/static` is set in the remote `.env`.
  - [Backend variables](#backend-variables) lists the variables that are optional or need explaining.
  - It is in the [data folder](#data-folder), so upgrades and reverts leave it alone.

### Backend variables

The backend checks its variables at startup and does not start if a required one is missing or a value is invalid.
Variables that are self-explanatory and required (e.g. `PORT`) are left out.

| Variable                                                                                | Required | Default                            | Meaning                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------- | -------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STATIC_FILE_ROOT`                                                                      | yes      |                                    | Folder of the built frontend, relative to the backend; `dist/static` in production                                                                                                                                                                                               |
| `DATABASE_URL`                                                                          | yes      |                                    | SQLite database; `pm2.config.js` sets it in production, which takes precedence over `.env`                                                                                                                                                                                       |
| `LOG_FILE_PATH`                                                                         | yes      |                                    | Log that `/api/logs` and the debug page read and the app rotates; `pm2.config.js` sets it in production, which takes precedence over `.env`                                                                                                                                      |
| `JWT_SECRET`                                                                            | yes      |                                    | Signs the login cookies and the tokens of AI assistants; changing it signs everyone out and disconnects the assistants                                                                                                                                                           |
| `USERNAME`, `PASSWORD`                                                                  | yes      |                                    | Login of the workshop (see "User roles" in the root `README.md`)                                                                                                                                                                                                                 |
| `ADMINISTRATION_USERNAME`, `ADMINISTRATION_PASSWORD`                                    | no       | none                               | Login of the administration, the only one with the debug page; set both or neither                                                                                                                                                                                               |
| `READONLY_USERNAME`, `READONLY_PASSWORD`                                                | no       | none                               | [Diagnostics login](#diagnostics-login); set both or neither                                                                                                                                                                                                                     |
| `BLOCK_NON_BROWSERS`                                                                    | no       | `false`                            | `true` answers `401` to requests without the headers of a browser (`Sec-Fetch-Dest` or `Accept-Language`), except those with the Basic auth of the diagnostics login and those of [AI assistants over MCP](#ai-assistants-over-mcp); they are logged as `non-browser` either way |
| `APP_MAIL_HOST`, `APP_MAIL_PORT`, `APP_MAIL_USER`, `APP_MAIL_PASSWORD`, `APP_MAIL_FROM` | yes      |                                    | SMTP server and sender address of the emails of the daily tasks                                                                                                                                                                                                                  |
| `APP_MAIL_NOTIFICATION_TO`                                                              | no       | none                               | Recipient of the TÜV reminders; without it they are not sent and an `ERROR` is logged                                                                                                                                                                                            |
| `APP_MAIL_ADMIN_TO`                                                                     | no       | none                               | Recipient of the email about a failed backup; without it the email is not sent and an `ERROR` is logged                                                                                                                                                                          |
| `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET`, `DROPBOX_REFRESH_TOKEN`                   | yes      |                                    | Dropbox app of the backups (see "Dropbox" in `backend/README.md`)                                                                                                                                                                                                                |
| `DROPBOX_PATH_PREFIX`                                                                   | no       | empty                              | Put in front of every Dropbox path (e.g. `/test` makes the backups go to `/test/backups/...`), to keep the backups of another installation apart                                                                                                                                 |
| `USE_HTTPS`, `HTTPS_PORT`, `HTTPS_PUBLIC_PORT`, `HTTPS_KEY_PATH`, `HTTPS_CERT_PATH`     | no       | `USE_HTTPS=false`                  | See [HTTPS](#https)                                                                                                                                                                                                                                                              |
| `PUBLIC_URL`                                                                            | no       | none                               | See [Forwarding to the domain](#forwarding-to-the-domain)                                                                                                                                                                                                                        |
| `MCP_PUBLIC_URL`                                                                        | no       | none                               | Turns on the access for [AI assistants over MCP](#ai-assistants-over-mcp); the `https` address of the app, without a path                                                                                                                                                        |
| `MCP_REDIRECT_HOSTS`                                                                    | no       | `claude.ai,claude.com,chatgpt.com` | Hosts of the assistants that users may connect, see [AI assistants over MCP](#ai-assistants-over-mcp)                                                                                                                                                                            |
| `DYNDNS_API_KEY`, `DYNDNS_HOST`                                                         | no       | none                               | See [Dynamic DNS](#dynamic-dns); set both or neither                                                                                                                                                                                                                             |
| `DISABLE_REQUEST_LOGGING`                                                               | no       | `false`                            | `true` stops logging HTTP requests                                                                                                                                                                                                                                               |
| `LOG_ASSET_REQUESTS`                                                                    | no       | `false`                            | `true` also logs the requests for the frontend's files under `/assets`                                                                                                                                                                                                           |
| `DOC_*`                                                                                 | yes      |                                    | Company details printed on invoices and offers                                                                                                                                                                                                                                   |

## Data folder

Everything that must survive a deployment is in `~/apps/data/car-repair/` on the production machine, outside the app folders (`car-repair`, `next-car-repair` and `backup-car-repair`), which upgrades and reverts swap:

| File                     | Content                                                                                              |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| `.env`                   | The [environment](#environment) of the backend                                                       |
| `production.db`          | The live database                                                                                    |
| `backup-production.db`   | The database from before the last upgrade, for a revert; only exists if that upgrade ran migrations  |
| `next-production.db`     | The copy an upgrade runs migrations on; only stays after a failed upgrade, until the next one        |
| `reverted-production.db` | The database that the last revert replaced, with the data entered between the upgrade and the revert |
| `logs/`                  | The [log](#reading-logs-without-ssh) with its older parts                                            |

`pm2.config.js` passes these paths to the app, and `backend/test/production-data.e2e-spec.ts` checks that all scripts agree on them and runs upgrades and reverts in a temporary folder.
The certificates (`~/apps/certificates`) and the [database backups](#database-backups-on-the-server) are in folders of their own, which deployments do not swap either.

## Node.js version

The production machine is a Raspberry Pi 2 Model B Rev 1.1 (Cortex-A7, ARMv7), which can only run a 32-bit OS.
Node.js 22 is the last release line with official `linux-armv7l` builds; Node.js 24 and later only ship 64-bit ARM builds.
So the application stays on Node.js 22, both on the server and in CI, and replacing the Pi is not an option.
`.tool-versions` holds the exact version for development and CI.
It may be newer than the one on the server (see the paths in `Makefile` and `pm2.config.js`), because development tools can require a newer Node.js 22 release than the server needs.
`engine-strict` makes npm check the `engines` of every dependency too, so a new dependency version can require raising `.tool-versions` within Node.js 22.
Production dependencies must keep working with the Node.js version on the server; the server has no `.npmrc` and only warns about mismatches.

Node.js 22 receives security fixes until 30 April 2027.
Updating to a newer major version would need the community builds of `unofficial-builds.nodejs.org`, if they publish one for ARMv7, and these changes:

- the Node.js paths in `Makefile` (`NODE_BIN`), `pm2.config.js` (`interpreter`) and `certbot-deploy-hook.sh` (`NODE_BIN`), `.tool-versions`, and `engines.node` in the three `package.json` and `package-lock.json` files
- a reinstall of `pm2` under the new Node.js version on the server (the next upgrade then rewrites the pm2 boot unit, see [Restart after a reboot](#restart-after-a-reboot))
- a forced `npm rebuild better-sqlite3` on the first deployment, because `prepare-next` reuses the `node_modules` of the current install, built for the old version
- a plan for `revert`, whose previous install still has native addons for the old version

## HTTPS

The app can serve HTTPS with a Let's Encrypt certificate for a domain, next to plain HTTP.
Plain HTTP always stays on, so the app can still be opened by IP address in the local network (e.g. `http://192.168.178.20:8080`), also when the domain or the certificate does not work.

- Requests over plain HTTP for a host name (the domain) are redirected to HTTPS, so the login is never sent unencrypted over the internet.
- Requests over plain HTTP for an IP address are not redirected, because the certificate does not cover the IP address; the login page can [forward to the domain](#forwarding-to-the-domain) instead.
- Requests over plain HTTP without a `Host` header, which only scanners send, are not redirected either, as there is no host to redirect to; the browser check and the scanner check handle them like any other request.
- The login cookie is marked `Secure` when it is set over HTTPS.
- `/.well-known/acme-challenge/` is served from `STATIC_FILE_ROOT` over plain HTTP, without login and without the browser check, so Let's Encrypt can validate the domain.

The remote `.env` settings (all except `USE_HTTPS` only needed with `USE_HTTPS=true`):

| Variable            | Content                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- |
| `USE_HTTPS`         | `true` to start the HTTPS server and the redirect (default `false`)                    |
| `HTTPS_PORT`        | Port the HTTPS server listens on, e.g. `8443` (the app user cannot bind 443)           |
| `HTTPS_PUBLIC_PORT` | Port browsers use for HTTPS, which the router forwards to `HTTPS_PORT` (default `443`) |
| `HTTPS_KEY_PATH`    | `/home/pi/apps/certificates/privkey.pem`                                               |
| `HTTPS_CERT_PATH`   | `/home/pi/apps/certificates/fullchain.pem`                                             |

### One-time setup

1. Point the domain to the router's public address (e.g. with MyFRITZ! or another dynamic DNS service).
2. In the router, forward the external port 80 to the app's `PORT` (Let's Encrypt only validates over port 80) and the external port 443 to `HTTPS_PORT`.
3. Install certbot on the server (`sudo apt install certbot`) and request the certificate with the deploy hook, which copies it to `~/apps/certificates` (readable by the app user) and restarts the app:

   ```bash
   sudo certbot certonly --webroot -w /home/pi/apps/car-repair/dist/static -d <domain> \
     --deploy-hook /home/pi/apps/deployment-car-repair/certbot-deploy-hook.sh
   ```

4. Add the variables above to `~/apps/data/car-repair/.env`, with `USE_HTTPS=true`, and restart the app with `pm2 restart car-repair`.

Certbot stores the webroot and the hook in `/etc/letsencrypt/renewal/<domain>.conf`, and the certbot package renews the certificate automatically (systemd timer or cron).
The app reads the certificate only at startup, so the hook restarts it after every renewal; it only runs when a certificate was actually renewed.
The hook script is part of this folder, which every upload of a new version copies to `~/apps/deployment-car-repair` on the server.

To check the setup:

```bash
# the certificates and their expiry dates
sudo certbot certificates
# whether a renewal would succeed (renews nothing and does not run the hook)
sudo certbot renew --dry-run
# past hook runs and their errors
sudo grep -i -A3 "hook" /var/log/letsencrypt/letsencrypt.log | tail -n 30
```

To turn HTTPS off, set `USE_HTTPS=false` and restart the app; plain HTTP then works for the domain too.

### Forwarding to the domain

With `PUBLIC_URL` in the remote `.env` (e.g. `PUBLIC_URL=http://example.com`), users who open the app by IP address see a hint with a link to the same page on the domain, after they logged in.
They can close it; it shows again after reloading the page.
The login cookie belongs to the address it was set on, so the domain needs its own login.

A plain HTTP address works with and without HTTPS, because the server redirects it to HTTPS if that is on.

The browser also remembers the domain, and from then on the login page forwards from the IP address to it over HTTPS, so old bookmarks keep working.
After the forwarding, a notice on the domain asks the user to replace the old bookmark; it is shown once the user is signed in and comes back whenever the old bookmark is used again.
Before that, it loads the icon of the app from the domain over HTTPS: if that fails or takes longer than 3 seconds (e.g. because HTTPS is off, or the domain or the certificate does not work), or if the user already started to sign in, the page stays on the IP address.
The login page never forwards in a browser that has not signed in by IP address before, because the app only tells signed-in users its domain, not scanners that open the IP address.
Restart the app after changing `PUBLIC_URL`.

### Dynamic DNS

The app keeps a [DNSExit](https://dnsexit.com) dynamic DNS entry pointed at the router's public IP address.
Set both variables in the remote `.env` and restart the app:

```txt
DYNDNS_API_KEY=<DNSExit API key>
DYNDNS_HOST=<host name, e.g. example.run.place>
```

At startup and every 12 minutes the app reads its public IP address from `https://api.ipify.org`.
Only if it differs from the address the host points to does it send an update, the same as `curl https://api.dnsexit.com/dns/ud/?apikey=<key> -d host=<host> -d ip=<ip>`.
The IP address is sent explicitly, because DNSExit would otherwise take the address of the request, which could be an IPv6 address.
DNSExit asks for more than 4 minutes between updates.
After a restart, the first run compares with the host's current DNS entry, so a restart sends no update.

- The log shows every update (`Dynamic DNS: <host> updated from <old> to <new>`) and a failure once until it works again (`/api/logs?grep=Dynamic%20DNS`)
- A JSON answer with a `code` other than 0 (success) or 1 (IP unchanged) counts as a failure, as does an error status; the next run retries (see the [DNSExit API documentation](https://dnsexit.com/dns/dns-api/))
- The API key is never logged
- `make task-dyndns` in `backend/` triggers an update on a local dev server

## Release via CI

The `deploy` workflow (`.github/workflows/deploy.yml`) is started manually from the GitHub Actions tab and only runs on `main`.
Choose one of these actions:

- `deploy` - run all tests, build, upload, and activate the new version (causes brief downtime)
- `upload` - run all tests, build, and upload without activating
- `upgrade` - activate the previously uploaded version (causes brief downtime)
- `revert` - roll back to the previous version (causes brief downtime, see [Reverting](#reverting))

Every upgrade backs up the database on the server first and runs pending migrations (see [Database Migrations](#database-migrations)).

Restrict the `production` environment's deployment branches to `main`, so its secrets are only available to runs from `main`.

The connection details and `frontend/.env.production` are secrets of that environment.
Each is only passed to the single step that needs it, but the `VITE_*` values end up in the frontend bundle, which every browser that opens the app downloads.

To set everything up, run these commands from the repository root with `SSH_ADDRESS`, `SSH_PORT`, and `SSH_USER` set and the [GitHub CLI](https://cli.github.com/) logged in:

```bash
# Create a dedicated deploy key
ssh-keygen -t ed25519 -C github-deploy -f github-deploy -N ''

# Authorize it on the production machine (without port forwarding or a terminal)
ssh -p "$SSH_PORT" "$SSH_USER@$SSH_ADDRESS" \
  "echo 'no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty $(cat github-deploy.pub)' >> ~/.ssh/authorized_keys"

# Store the secrets in the production environment
gh secret set SSH_PRIVATE_KEY --env production < github-deploy
# SSH stores the host key as "[address]:port", or as the bare address for port 22
if [ "$SSH_PORT" = 22 ]; then KNOWN_HOST="$SSH_ADDRESS"; else KNOWN_HOST="[$SSH_ADDRESS]:$SSH_PORT"; fi
ssh-keygen -F "$KNOWN_HOST" | grep -v '^#' | gh secret set SSH_KNOWN_HOSTS --env production
gh secret set SSH_ADDRESS --env production --body "$SSH_ADDRESS"
gh secret set SSH_PORT --env production --body "$SSH_PORT"
gh secret set SSH_USER --env production --body "$SSH_USER"
gh secret set FRONTEND_ENV_PRODUCTION --env production < frontend/.env.production

# The private key now only lives in GitHub
rm github-deploy github-deploy.pub
```

`SSH_KNOWN_HOSTS` is taken from your own `known_hosts`, so connect to the production machine once with the same `SSH_ADDRESS` and `SSH_PORT` before running this.
If `ssh-keygen -F "$KNOWN_HOST"` prints nothing, the secret would be empty and the workflow fails in its "Set up SSH" step.
To revoke the deploy key, remove its line from `~/.ssh/authorized_keys` on the production machine.

## Release from a local machine

This needs SSH access to the server and the `SSH_USER`, `SSH_ADDRESS`, and `SSH_PORT` environment variables.

- `make deploy-build` runs all tests, builds, and uploads the new version
- `make deploy-upgrade` activates it and runs pending migrations (causes brief downtime)
- `make deploy-revert` rolls back to the previous version (see [Reverting](#reverting))

## Deployed version

Every build records its commit, branch, uncommitted changes, and build time in `dist/build-info.txt`.
`make deploy-read-version` prints it for the active version on the production machine and lists the commits on `main` that are not deployed yet.
On the production machine, the file is `~/apps/car-repair/dist/build-info.txt` (and `~/apps/next-car-repair/dist/build-info.txt` for an uploaded but not yet activated version).

## Database Migrations

Migrations never run on application startup, but every upgrade runs the pending ones, so there is no separate release variant for them.
`make deploy-upload` uploads `backend/prisma/migrations/` next to the build.
An upgrade stops production, backs up the database (see below), and copies it to `next-production.db` in the [data folder](#data-folder).
Before it stops, the app finishes the running requests (for at most 10 seconds) and closes the database, so the stop does not interrupt what a user is saving.
It then runs the pending migrations on that copy with `scripts/1970-01-01-migrate.js`.
Without pending migrations it deletes the copy, and the live database stays as it is.
Otherwise it checks the copy with SQLite's integrity and foreign key checks, and puts it in place of the live database, which becomes `backup-production.db`.
Only if the migrations and checks succeed does it activate the new version and start the app again.
The version from before the previous upgrade is moved to `~/apps/outdated-car-repair` and deleted once the app is running, because deleting it takes the Raspberry Pi about 20 seconds.

If any step after stopping production fails, the new version is not activated: the previous version is started again with its untouched database, and the deployment reports the failure.
The uploaded version stays in `~/apps/next-car-repair` for investigation.

The migration script refuses to run when:

- a migration applied to the database is missing from the new version (the database is newer than the code),
- an applied migration was modified after it was applied,
- a previous migration failed (restore the database from a backup first), or
- the database has tables but no migration history (it must be baselined manually).

On the server, `cd ~/apps/deployment-car-repair && make backup-database`, `make check-database`, or `make migrate` run a single step against the active install.
They use the uploaded migrations and the Node.js-only migration script, as the server cannot run the Prisma CLI (see `backend/README.md`): never use the backend development migration command on deployed data.

## Database Backups on the Server

Every upgrade (with or without migrations) copies the database to `~/apps/database-backups/` while production is stopped.
If stopping the app interrupted a write, the backup first undoes it, as the app would on its next start.
The copies are named `<time>_<commit>.db`, where the commit is the version that used the database until then.
The 10 newest copies are kept, so deploying several times in a row does not lose the copy from before a migration.
These copies are in addition to the nightly Dropbox backup (see [Scheduled tasks](#scheduled-tasks)).

`make list-database-backups` lists them, newest first.
To restore one, stop the app, move the live database away, copy the backup in its place, and start the app again:

```bash
pm2 stop car-repair
cd ~/apps/data/car-repair
replaced=replaced-$(date +%Y-%m-%dT%H-%M-%S)
mkdir "$replaced" && mv production.db* "$replaced"/
cp ~/apps/database-backups/<time>_<commit>.db production.db
pm2 start car-repair
```

Never copy a backup over the live database, and never move or delete a database without the `production.db-journal` that SQLite may keep next to it, which `production.db*` includes.
That file belongs to an interrupted write, and SQLite would apply it to any other database at the same path, which can damage it.
Delete the `replaced-...` folder once the restored database is fine.

Make sure the restored database matches the schema of the running version: the commit in the file name tells which version it belongs to.

## Reverting

A revert swaps back the previous version of the app.
What happens to the database depends on the last upgrade:

- If it ran no migrations, the database stays as it is, with all data entered since then.
- If it ran migrations, the previous version may not work with the migrated database, so the database from before the upgrade comes back.
  Data entered since the upgrade is then missing in the app; the replaced database stays in the [data folder](#data-folder) as `reverted-production.db` until the next revert of this kind.

The `.env` and the log always stay as they are.
Only one step back is possible: after a revert, there is no previous version until the next upgrade.

## Restart after a reboot

pm2 restarts the app when it crashes.
After a reboot of the server, the systemd unit `pm2-pi` created by `pm2 startup` starts pm2 again, which restores the processes stored by `pm2 save` (every upgrade and revert runs it).
The unit holds the absolute path of pm2 under nvm, so it breaks silently when the Node.js version changes.

Every upgrade and revert therefore runs `make ensure-boot-startup`, which checks that the unit is enabled and uses the pm2 of the Node.js version in `Makefile`, and rewrites it with `pm2 startup` otherwise.
Rewriting needs `sudo` without a password; if that fails, the deployment fails after the app is running again and prints the command to run by hand on the server.

To check it after a reboot:

```bash
pm2 list
journalctl -u pm2-pi -b --no-pager
```

## Running scripts remotely

Backend scripts (`backend/scripts/`) are included in every `make deploy-build` upload.
To push only the scripts without a full deploy:

```bash
make deploy-script
```

To execute a script, SSH into the machine and run it with Node.js from `~/apps/car-repair/`.
Scripts for the production machine are plain `.js` files that only use Node.js built-ins, because native addons and `prisma generate` are very slow or fail there:

```bash
make deploy-ssh
cd ~/apps/car-repair && node scripts/<filename.js> <args>
```

## Scheduled tasks

Backup and notification jobs run inside the NestJS process via `@nestjs/schedule` — no external cron jobs are needed for application tasks.

## Reading logs without SSH

The application log can be read through `GET /api/logs`, or on the "Debug" page (`/debug`) of the app, which shows and downloads it with the options below.
Both need the administration login; the endpoint also accepts the [diagnostics login](#diagnostics-login).

The log is `logs/app.log` in the [data folder](#data-folder).
At 4:00 every night the app moves its content to `app.log.1` if it is larger than 1 MB (see [Rules for the log file](#rules-for-the-log-file)).
Before that, it adds the `ERROR` and `FATAL` lines of the older `app.log.1` to `app.log.errors`, which keeps the newest 1 MB of them, so errors stay available much longer than the other lines.
The endpoint returns the three files, the oldest lines first.

Every line has a level (`LOG`, `WARN`, `ERROR` or `FATAL`), including each line of a stack trace.
Failed requests (status 5xx) are logged as `ERROR`, rejected logins and requests from scanners and non-browsers as `WARN`, and errors that crash the app as `FATAL`.
Request lines name the user after the host: the signed-in user name, `invalid-credentials` for a rejected username and password, `invalid-token` for a rejected login cookie (e.g. an expired one), or `-` without a login, as for all pages and static files.

The endpoint returns plain text with color codes removed, and accepts these optional query params:

| Param        | Meaning                                                                | Like         |
| ------------ | ---------------------------------------------------------------------- | ------------ |
| `level`      | only keep lines of this level or a more severe one (`warn` or `error`) |              |
| `grep`       | only keep lines matching this regular expression                       | `grep -E`    |
| `exclude`    | drop lines matching this regular expression                            | `grep -v -E` |
| `ignoreCase` | `true` to match `grep` and `exclude` case-insensitively                | `grep -i`    |
| `context`    | also keep this many lines before and after every match                 | `grep -C`    |
| `tail`       | only return the last N lines after filtering                           | `tail -n`    |
| `download`   | `true` to save the result as a `.log` file                             |              |

Examples (URL-encode special characters such as `|` as `%7C`):

```text
/api/logs?tail=200
/api/logs?level=error&download=true
/api/logs?level=warn&exclude=non-browser%7Cscanner
/api/logs?grep=Dropbox&ignoreCase=true&context=10
```

## Querying the database without SSH

The "SQL" tab of the debug page runs one SQL statement against the live database through `POST /api/sql` (body `{"sql": "SELECT ..."}`).
The connection is read-only, so anything that would change the database fails.
The response holds the column names and at most 1000 rows; `truncated` is `true` if more were dropped.

The "Aktivität" tab shows two tables, also available as JSON with UTC timestamps:

- `GET /api/database-overview/last-page-loads`: the latest page load of each user with the device (see [Device of the user](../DEVELOPMENT.md#device-of-the-user)) and the latest use of an [AI assistant](#ai-assistants-over-mcp) that they connected, as long as it stays connected
- `GET /api/database-overview`: how many clients, cars, articles, orders and documents there are and when one was last created or changed

## fail2ban

[fail2ban](https://github.com/fail2ban/fail2ban) blocks IP addresses in the firewall after too many failed logins, both to the app and over SSH, and after too many requests from scanners and other tools that the app rejects.
The app itself does not limit failed logins.

- `sshd` jail: 5 failed SSH logins within an hour, read from the systemd journal, block the IP address on every port.
- `car-repair` jail: 10 failed app logins within an hour block the IP address on the ports of the app, so someone who mistyped the app password can still log in over SSH to lift the ban.
  It counts the request lines with the user `invalid-credentials` (see [Reading logs without SSH](#reading-logs-without-ssh)); expired login cookies do not count.
- `car-repair-scanner` jail: 3 requests within an hour for paths of known attacks (e.g. `/.env`, `/wp-login.php`, request lines tagged `[scanner]`) block the IP address on the ports of the app.
  No user of the app requests such paths, from a browser or not.
- `car-repair-non-browser` jail: 30 requests within an hour without browser headers that the app rejects without credentials (request lines tagged `[non-browser]` with the user `-`, only with `BLOCK_NON_BROWSERS`) block the IP address on the ports of the app.
  It is more lenient than the others, so a script or a `curl` call without the diagnostics login does not lead to a ban right away.
  The diagnostics login with Basic auth never counts, as the app lets it through.
- A ban lasts an hour, and every further ban of the same address lasts twice as long as the one before, up to a week.
- The Pi itself and the local network (`192.168.0.0/16`, `10.0.0.0/8`, `172.16.0.0/12`) are never banned, so the workshop cannot lock itself out.
  This relies on the router passing on the public address of requests from the internet, as the request log shows; if they all came from the router's address, the app jail would block nobody.

The configuration is in [`fail2ban/`](./fail2ban), laid out like `/etc/fail2ban`, which links to these files.
Every deployment copies them to `~/apps/deployment-car-repair/fail2ban/`, and `make update` (the `deploy-upgrade` step) applies them with `make fail2ban-reload`, which checks the configuration first; a revert and a failed upgrade reload it too.
All jails of the app read `app.log` with the same filter, `filter.d/car-repair.conf`, whose parameter `mode` selects the lines.
`fail2ban.local` lowers fail2ban's own log (`/var/log/fail2ban.log`) to bans, unbans and errors, because at the default level it logs every failed attempt, thousands of lines a day on the SD card.
The ports of the app are not in the public repository: they are set only on the production machine, in `/etc/fail2ban/jail.d/car-repair-ports.local`.
The other jails of the app take their ports from the `car-repair` jail, so this file covers them too.
Without it the jails of the app block every port.
The jail blocks the ports the app listens on (`PORT` and `HTTPS_PORT` in `.env`), not the external ones of the router.
List `HTTPS_PORT` even while `USE_HTTPS` is off, so that the jail covers HTTPS as soon as it is turned on, and change the file whenever one of the ports changes.

To set it up on the production machine, after a deployment or `make deploy-upload` has copied the `deployment-car-repair` folder there and created the log:

```bash
sudo apt-get install -y fail2ban python3-systemd
sudo ln -sf ~/apps/deployment-car-repair/fail2ban/fail2ban.local /etc/fail2ban/fail2ban.local
sudo ln -sf ~/apps/deployment-car-repair/fail2ban/jail.local /etc/fail2ban/jail.local
sudo ln -sf ~/apps/deployment-car-repair/fail2ban/filter.d/car-repair.conf /etc/fail2ban/filter.d/car-repair.conf
sudo ln -sf ~/apps/deployment-car-repair/fail2ban/filter.d/sshd.local /etc/fail2ban/filter.d/sshd.local
# PORT and HTTPS_PORT of the app, comma-separated, e.g. 8080,8443 (`sudo ss -tlnp | grep node` lists those in use)
printf '[car-repair]\nport = %s\n' '<ports>' | sudo tee /etc/fail2ban/jail.d/car-repair-ports.local
cd ~/apps/deployment-car-repair && make fail2ban-reload
```

To check it and lift a ban:

```bash
sudo fail2ban-client status sshd
sudo fail2ban-client status car-repair            # failed logins and banned addresses
sudo fail2ban-client set car-repair unbanip <ip>  # e.g. someone who mistyped the app password
sudo fail2ban-client unban <ip>                   # in every jail
sudo tail -n 50 /var/log/fail2ban.log             # bans and unbans
```

The "fail2ban" tab of the debug page and `GET /api/fail2ban/status` show the same without SSH: for each jail the output of `fail2ban-client` and the settings.
A jail with more than 5 banned addresses lists only the addresses; `sudo fail2ban-client get <jail> banip --with-time` prints when their bans end.
The settings are the lines of `jail.local` and `jail.d/*.local` in `/etc/fail2ban`: `[DEFAULT]` applies to all jails, the section of the jail overrides it, and the last of several lines for the same setting counts.
A change of these files shows up there before `make fail2ban-reload` applies it.

### Rules for the log file

Never shorten `app.log` to a part of its content, copy it back, or replace it with another file, not even with the same content.
fail2ban then reads the file again from the start and counts every old failure as if it had just happened, whatever its timestamp, so a user with a few failed logins over several days gets banned.
Restarting or reloading fail2ban with an unchanged log is harmless, and so is emptying the log completely, which is how the app rotates it.
Old log content belongs in `app.log.1` and `app.log.errors`, which fail2ban does not read.

These are the signs of such a change:

- `/var/log/fail2ban.log` contains "Detected a log entry ... before the current time in operation mode. This looks like a timezone problem".
- Many bans start within the same few seconds.
- An address is banned with fewer recent failures in the log than the `maxretry` of the jail.

The path of the log is set in `pm2.config.js`, `prepare-data.sh`, `fail2ban/jail.local` and the `Makefile` in the root of the repository; `backend/test/production-data.e2e-spec.ts` checks that they agree.
Reading the same lines from another path also counts them again: when the path changes, start with an empty log and make the old one `app.log.1`.

### Permissions

`fail2ban-client` needs root, so the app runs it with `sudo -n`, as do `make fail2ban-reload` and the deployment.
The app reads the settings from the files in `/etc/fail2ban` without `sudo`, so they must stay readable for every user, which is the default.
The default user `pi` may use `sudo` without a password; for a user that may not, allow exactly these commands with `sudo visudo -f /etc/sudoers.d/car-repair-fail2ban`:

```text
<user> ALL=(root) NOPASSWD: /usr/bin/fail2ban-client status, /usr/bin/fail2ban-client status *, /usr/bin/fail2ban-client get * banip --with-time, /usr/bin/fail2ban-client -t, /usr/bin/systemctl reload-or-restart fail2ban
```

## Diagnostics login

Setting `READONLY_USERNAME` and `READONLY_PASSWORD` in the remote `.env` and restarting the app adds a technical login for investigating problems, for developers and coding assistants with a shell, such as Claude Code.
It is not meant for the [AI assistants over MCP](#ai-assistants-over-mcp), which use the login of the user who connects them.
It may read all data and use the debug endpoints below, and gets `403` for anything that creates, changes or deletes data.

The login works like the normal one: sign in once, then send the returned cookie with every request.
Because production rejects requests that do not look like a browser, `curl` needs an `Accept-Language` header:

```bash
BASE=https://<domain>  # or http://<ip-address>:<port> in the local network
curl -c cookies.txt -H 'Accept-Language: de' -H 'Content-Type: application/json' \
  -d '{"userName": "<READONLY_USERNAME>", "password": "<READONLY_PASSWORD>"}' \
  "$BASE/api/auth/sign-in"
curl -b cookies.txt -H 'Accept-Language: de' "$BASE/api/clients?search=Meyer"
curl -b cookies.txt -H 'Accept-Language: de' "$BASE/api/logs?level=error"
```

The debug endpoints `POST /api/sql`, `GET /api/logs`, `GET /api/database-overview` (with `last-page-loads`) and `GET /api/fail2ban/status` also accept these credentials as HTTP Basic auth, without a sign-in or an `Accept-Language` header.
All other endpoints and logins reject Basic auth with `401`.

```bash
curl -u '<READONLY_USERNAME>:<READONLY_PASSWORD>' -H 'Content-Type: application/json' \
  -d '{"sql": "SELECT COUNT(*) FROM \"Order\""}' "$BASE/api/sql"
```

This is the format of a Claude network secret of type "username and password", so a Claude cloud environment can hold the credentials as a network secret for the app's host.
The proxy only adds network secrets to HTTPS requests, so this needs the app reachable over [HTTPS](#https) by its domain; over plain HTTP, give the credentials to the session as environment variables instead.

## AI assistants over MCP

Users can connect Claude and other assistants that support MCP (Model Context Protocol) to the app.
The assistant can then search and read clients, cars, orders, documents and articles.
If the user allows it, the assistant can also create and change clients, cars, orders and articles, and create offers and invoices, but only one invoice for each order.
It can never delete anything, except positions of an order.
Users can also dictate, e.g. an invoice from the workshop: the searches find misspelled and misheard names, license plates and parts, and the assistant answers in the language of the user but writes the orders and invoices in German.
Everything it reads goes to the provider of the assistant, including the personal data of the clients.

To turn it on, set `MCP_PUBLIC_URL=https://<domain>` in the remote `.env` and restart the app.
Assistants in the cloud, such as the Claude app, connect from the servers of their provider, so the app needs [HTTPS](#https) and must be reachable from the internet; Claude only connects to port 443.
Without the variable, all endpoints for assistants answer `404`.

### Connecting an assistant

- Claude app (web, desktop or phone): add a custom connector with the address `https://<domain>/api/mcp`.
- Claude Code: `claude mcp add --transport http car-repair https://<domain>/api/mcp`, then log in with `/mcp`.
- Other assistants: add a remote MCP server with the same address and OAuth as the login; they need to support dynamic client registration.

The assistant opens the app in the browser, where the user signs in with their normal login, checks on the page which login the assistant would use, chooses "Nur lesen" (the default) or "Lesen und ändern", and allows the access.
For creating invoices the user has to choose "Lesen und ändern", which is not the default.
Every login of the app can connect assistants, and all of them can read the same; the diagnostics login cannot allow changes.
To change the access later, connect the assistant again and disconnect the earlier connection.
Assistants that were connected before this choice existed can only read.

Assistants in the cloud can only be connected if the host they return to after the login is in `MCP_REDIRECT_HOSTS` (comma-separated, with the port if it is not 443).
This keeps strangers from tricking a user into connecting an assistant of theirs.
Setting the variable replaces the default, so list Claude and ChatGPT too if they should keep working.
Programs on the user's own computer (`http://localhost`) are always allowed.

### Disconnecting an assistant

- The tab "KI-Assistenten" of the debug page lists the connected assistants of all logins with their access and last use, and disconnects each of them at once.
  Only the administration sees it.
- An assistant that is not used for 30 days has to be connected again.
- Changing the password of a login disconnects all assistants that were connected with it.
- Without `MCP_PUBLIC_URL`, no assistant has access.

### Assistants in the log

One login can connect several assistants, so the log names each one with the start of its connection id, which the tab "KI-Assistenten" shows too:

- `/api/logs?grep=McpService` lists each use of a tool, e.g. `Tool search_clients for <login> via "Claude" (3f2a91c4)`, but not what was searched for.
- `/api/logs?grep=Saved` lists what assistants created or changed, e.g. `Saved client 12 (city, email) for <login> via "Claude" (3f2a91c4)`, with the names of the fields but not their values.
- `/api/logs?grep=rejected:` lists the calls that the app refused, with the reason, e.g. `Tool get_order for <login> via "Claude" (3f2a91c4) rejected: Record not found`.
- `/api/logs?grep=OAuthService` lists when an assistant was connected, got new tokens or was disconnected.
- `/api/logs?grep=3f2a91c4` lists everything about one assistant.

The request lines of `/api/mcp` only show the login.
