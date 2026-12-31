.PHONY: *

# keep in step with the Node.js path in pm2.config.js and certbot-deploy-hook.sh
NODE_BIN := /home/pi/.nvm/versions/node/v22.22.2/bin
export PATH := $(NODE_BIN):$(PATH)

# The .env, the database and the log are outside the app folders, which activate-next and revert swap
# (see "Data folder" in README.md; keep the path in step with pm2.config.js and prepare-data.sh).
DATA_DIR := $(HOME)/apps/data/car-repair
DATABASE := $(DATA_DIR)/production.db
# the migrated copy, until activate-next puts it in place
NEXT_DATABASE := $(DATA_DIR)/next-production.db
# the database from before the last upgrade, for revert; it only exists if that upgrade ran migrations
BACKUP_DATABASE := $(DATA_DIR)/backup-production.db
# the database that the last revert replaced
REVERTED_DATABASE := $(DATA_DIR)/reverted-production.db

# Database copies taken on every deployment.
BACKUP_DIR := $(HOME)/apps/database-backups
# Number of copies to keep: deploying several times in a row must not push out the copy from before a migration.
BACKUP_KEEP := 10

# Pending migrations run on a copy of the database, which replaces it when the new version is activated.
# Every step between stopping production and activate-next leaves the live version and its database unchanged,
# so on failure the previous version is started again with it.
update: prepare-next
	@$(MAKE) prepare-data backup-database migrate-next || $(MAKE) restart-after-failure
	$(MAKE) activate-next
	$(MAKE) start-production
	$(MAKE) ensure-boot-startup
	$(MAKE) fail2ban-reload
	$(MAKE) delete-outdated

# Checks that the .env and the database exist, as the app would create an empty database, and creates the log.
prepare-data: stop-production
	sh ./prepare-data.sh

start-production: prepare-data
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

# Deleting an install takes the Raspberry Pi about 20 seconds because of its node_modules,
# so activate-next only moves the outdated backup aside, and it is deleted while the app is running.
delete-outdated:
	rm -rf ~/apps/outdated-car-repair

# An upgrade that failed after activate-next leaves the outdated backup behind, and activate-next needs its place.
prepare-next: delete-outdated
	@# Hardlink node_modules from the current install instead of copying — near-instant, no extra disk usage.
	@# -P keeps symlinks (e.g. node_modules/.bin) as symlinks; plain -rl would hardlink their targets instead.
	cp -rlP ~/apps/car-repair/node_modules ~/apps/next-car-repair
	@# Only run npm install when the lockfile changed; skips the slow linking step on code-only deploys.
	@# Without optional packages: npm counts the Prisma CLI as one, which takes half of node_modules and is not needed here.
	@# node_modules/.bin is removed first so npm recreates every command link; install scripts such as
	@# better-sqlite3's run prebuild-install from there and fall back to a very slow compile if it is broken.
	if ! diff -q ~/apps/car-repair/package-lock.json ~/apps/next-car-repair/package-lock.json > /dev/null 2>&1; then \
		echo "package-lock.json changed — running npm install"; \
		rm -rf ~/apps/next-car-repair/node_modules/.bin; \
		cd ~/apps/next-car-repair && npm install --omit=dev --omit=optional --no-audit; \
	else \
		echo "package-lock.json unchanged — skipping npm install"; \
	fi

stop-production:
	pm2 delete car-repair || true

activate-next:
	if [ -e ~/apps/backup-car-repair ]; then mv ~/apps/backup-car-repair ~/apps/outdated-car-repair; fi
	mv ~/apps/car-repair ~/apps/backup-car-repair
	mv ~/apps/next-car-repair ~/apps/car-repair
	@# Without migrations the database stays as it is, and a revert keeps it.
	rm -f $(BACKUP_DATABASE)
	if [ -e $(NEXT_DATABASE) ]; then mv $(DATABASE) $(BACKUP_DATABASE) && mv $(NEXT_DATABASE) $(DATABASE); fi

# Applies pending migrations to the database of the active install (node:sqlite is still experimental in Node 22; its warning is hidden).
migrate:
	cd ~/apps/car-repair && \
		node --disable-warning=ExperimentalWarning scripts/1970-01-01-migrate.js \
			--db $(DATABASE) --migrations ./prisma/migrations

# The migration script does nothing without pending migrations; then the copy is not needed.
# After a failure the copy stays for investigation, until the next upgrade.
migrate-next:
	rm -f $(NEXT_DATABASE)*
	cd ~/apps/next-car-repair && \
		node ../deployment-car-repair/database.js backup $(DATABASE) $(NEXT_DATABASE) && \
		before=$$(node ../deployment-car-repair/database.js migration-count $(NEXT_DATABASE)) && \
		node --disable-warning=ExperimentalWarning scripts/1970-01-01-migrate.js \
			--db $(NEXT_DATABASE) --migrations ./prisma/migrations && \
		after=$$(node ../deployment-car-repair/database.js migration-count $(NEXT_DATABASE)) && \
		if [ "$$before" = "$$after" ]; then \
			rm $(NEXT_DATABASE); \
		else \
			echo "Applied $$((after - before)) migration(s), checking the database" && \
			node ../deployment-car-repair/database.js check $(NEXT_DATABASE); \
		fi

# Copy name: <time>_<commit of the version that used this database>.db, so names sort chronologically.
backup-database:
	mkdir -p $(BACKUP_DIR)
	cd ~/apps/car-repair && \
		commit=$$(sed -n 's/^commit=//p' dist/build-info.txt 2>/dev/null | cut -c1-12) && \
		node ../deployment-car-repair/database.js backup $(DATABASE) "$(BACKUP_DIR)/$$(date +%Y-%m-%dT%H-%M-%S)_$${commit:-unknown}.db"
	ls -1 $(BACKUP_DIR)/*.db | sort -r | tail -n +$$(( $(BACKUP_KEEP) + 1 )) | xargs -r rm -v --

list-database-backups:
	@ls -1 $(BACKUP_DIR)/*.db 2>/dev/null | sort -r || echo "No database backups in $(BACKUP_DIR)"

check-database:
	cd ~/apps/car-repair && node ../deployment-car-repair/database.js check $(DATABASE)

# Restores the previous version. Only if the last upgrade ran migrations, which the previous version may not work with,
# the database from before it comes back too: data written since then is then only in REVERTED_DATABASE.
# A journal of an interrupted write belongs to the database it was written for: SQLite would apply it to the other one.
revert:
	@test -d ~/apps/backup-car-repair || { echo "There is no previous version to revert to"; exit 1; }
	$(MAKE) stop-production
	rm -rf ~/apps/next-car-repair
	mv ~/apps/car-repair ~/apps/next-car-repair
	mv ~/apps/backup-car-repair ~/apps/car-repair
	if [ -e $(BACKUP_DATABASE) ]; then \
		rm -f $(REVERTED_DATABASE)*; \
		if [ -e $(DATABASE)-journal ]; then mv $(DATABASE)-journal $(REVERTED_DATABASE)-journal; fi && \
		mv $(DATABASE) $(REVERTED_DATABASE) && mv $(BACKUP_DATABASE) $(DATABASE); \
	fi
	$(MAKE) start-production
	$(MAKE) ensure-boot-startup
	$(MAKE) fail2ban-reload
