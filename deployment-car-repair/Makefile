.PHONY: *

# keep in step with the Node.js path in pm2.config.js and certbot-deploy-hook.sh
NODE_BIN := /home/pi/.nvm/versions/node/v22.22.2/bin
export PATH := $(NODE_BIN):$(PATH)

# Database copies taken on every deployment, kept outside the app folders so that
# swapping or deleting those folders (activate-next, revert) never touches them.
BACKUP_DIR := $(HOME)/apps/database-backups
# Number of copies to keep: deploying several times in a row must not push out the copy from before a migration.
BACKUP_KEEP := 10

# Pending migrations run on the copied database in the next install, before it is activated.
# Every step between stopping production and activate-next leaves the live install untouched,
# so on failure the previous version is started again and production keeps its database.
update: prepare-next stop-production
	@$(MAKE) backup-database copy-production-state prepare-log migrate-next || $(MAKE) restart-after-failure
	$(MAKE) activate-next
	$(MAKE) start-production
	$(MAKE) ensure-boot-startup
	$(MAKE) fail2ban-reload

# Creates the log that pm2 writes and fail2ban watches, before either of them starts with its path.
prepare-log:
	sh ./prepare-log.sh

start-production: prepare-log
	pm2 start pm2.config.js
	pm2 save

# After a reboot, the systemd unit created by `pm2 startup` restores the processes stored by `pm2 save`.
# The unit holds the absolute path of pm2 from when it was created, so it is rewritten when that path changed
# (e.g. after a Node.js update). It runs after the app is up again: a failure only affects the next reboot.
ensure-boot-startup:
	@user=$$(id -un) && \
		pm2=$$(realpath "$(NODE_BIN)/pm2") && \
		if grep -qxF "ExecStart=$$pm2 resurrect" "/etc/systemd/system/pm2-$$user.service" 2>/dev/null && \
			systemctl is-enabled --quiet "pm2-$$user"; then \
			echo "pm2 boot unit is up to date ($$pm2)"; \
		else \
			echo "pm2 boot unit is missing or uses another pm2 than $$pm2: rewriting it"; \
			sudo -n env "PATH=$(NODE_BIN):$$PATH" "$$pm2" startup systemd -u "$$user" --hp "$$HOME" || { \
				echo ""; \
				echo "Could not rewrite the pm2 boot unit, so the app may not start after a reboot."; \
				echo "Run on the server: sudo env PATH=$(NODE_BIN):\$$PATH $$pm2 startup systemd -u $$user --hp $$HOME"; \
				exit 1; \
			}; \
		fi

# Applies the fail2ban configuration in fail2ban/, which the symlinks in /etc/fail2ban point to (see "fail2ban" in README.md).
# A deployment copies a new version of it here, so `update` runs this too; without fail2ban it does nothing.
# So do a revert and a failed deployment, because the app may start with another log path than the one fail2ban watches.
# It runs after the app is up again, so a failure does not affect the app; `fail2ban-client -t` checks the configuration first.
fail2ban-reload:
	@if ! command -v fail2ban-client > /dev/null; then echo "fail2ban is not installed: skipping its reload"; exit 0; fi; \
		sudo -n fail2ban-client -t && sudo -n systemctl reload-or-restart fail2ban && systemctl is-active fail2ban

restart-after-failure:
	@echo ""
	@echo "Deployment failed before the new version was activated: restarting the previous version with its unchanged database."
	@echo ""
	$(MAKE) start-production
	-$(MAKE) fail2ban-reload
	@exit 1

prepare-next:
	@# Hardlink node_modules from the current install instead of copying — near-instant, no extra disk usage.
	@# -P keeps symlinks (e.g. node_modules/.bin) as symlinks; plain -rl would hardlink their targets instead.
	cp -rlP ~/apps/car-repair/node_modules ~/apps/next-car-repair
	@# Only run npm install when the lockfile changed; skips the slow linking step on code-only deploys.
	@# node_modules/.bin is removed first so npm recreates every command link; install scripts such as
	@# better-sqlite3's run prebuild-install from there and fall back to a very slow compile if it is broken.
	if ! diff -q ~/apps/car-repair/package-lock.json ~/apps/next-car-repair/package-lock.json > /dev/null 2>&1; then \
		echo "package-lock.json changed — running npm install"; \
		rm -rf ~/apps/next-car-repair/node_modules/.bin; \
		cd ~/apps/next-car-repair && npm install --omit=dev --no-audit; \
	else \
		echo "package-lock.json unchanged — skipping npm install"; \
	fi

stop-production:
	pm2 delete car-repair || true

copy-production-state:
	@# copy over the production configuration
	cp ~/apps/car-repair/.env ~/apps/next-car-repair
	@# copy over the database
	cp ~/apps/car-repair/*.db ~/apps/next-car-repair

activate-next:
	rm -rf ~/apps/backup-car-repair
	mv ~/apps/car-repair ~/apps/backup-car-repair
	mv ~/apps/next-car-repair ~/apps/car-repair

# Applies pending migrations to the database of the active install (node:sqlite is still experimental in Node 22; its warning is hidden).
migrate:
	cd ~/apps/car-repair && \
		node --disable-warning=ExperimentalWarning scripts/1970-01-01-migrate.js \
			--db "$$(node ../deployment-car-repair/database.js path)" --migrations ./prisma/migrations

# The migration script does nothing without pending migrations; the database is only checked if it applied any.
# The database must be the copy inside the next install: an absolute DATABASE_URL would migrate the live one.
migrate-next:
	cd ~/apps/next-car-repair && \
		database=$$(node ../deployment-car-repair/database.js path) && \
		case "$$database" in "$$PWD"/*) ;; *) echo "DATABASE_URL must point into the install, got $$database"; exit 1;; esac && \
		before=$$(node ../deployment-car-repair/database.js migration-count) && \
		node --disable-warning=ExperimentalWarning scripts/1970-01-01-migrate.js \
			--db "$$database" --migrations ./prisma/migrations && \
		after=$$(node ../deployment-car-repair/database.js migration-count) && \
		if [ "$$before" = "$$after" ]; then \
			echo "No pending migrations"; \
		else \
			echo "Applied $$((after - before)) migration(s), checking the database" && \
			node ../deployment-car-repair/database.js check; \
		fi

# Copy name: <time>_<commit of the version that used this database>.db, so names sort chronologically.
backup-database:
	mkdir -p $(BACKUP_DIR)
	cd ~/apps/car-repair && \
		commit=$$(sed -n 's/^commit=//p' dist/build-info.txt 2>/dev/null | cut -c1-12) && \
		node ../deployment-car-repair/database.js backup "$(BACKUP_DIR)/$$(date +%Y-%m-%dT%H-%M-%S)_$${commit:-unknown}.db"
	ls -1 $(BACKUP_DIR)/*.db | sort -r | tail -n +$$(( $(BACKUP_KEEP) + 1 )) | xargs -r rm -v --

list-database-backups:
	@ls -1 $(BACKUP_DIR)/*.db 2>/dev/null | sort -r || echo "No database backups in $(BACKUP_DIR)"

check-database:
	cd ~/apps/car-repair && node ../deployment-car-repair/database.js check

# Restores the previous install including its database: data written since the last deployment is lost.
revert:
	rm -rf ~/apps/next-car-repair
	mv ~/apps/car-repair ~/apps/next-car-repair
	mv ~/apps/backup-car-repair ~/apps/car-repair

	pm2 delete car-repair || true
	$(MAKE) start-production
	$(MAKE) ensure-boot-startup
	$(MAKE) fail2ban-reload
