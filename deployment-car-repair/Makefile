export PATH := /home/pi/.nvm/versions/node/v22.22.2/bin:$(PATH)

update:
	@# Hardlink node_modules from the current install instead of copying — near-instant, no extra disk usage.
	@# Falls back silently (-) if car-repair does not exist yet (first deploy).
	@# -P keeps symlinks (e.g. node_modules/.bin) as symlinks; plain -rl would hardlink their targets instead.
	-cp -rlP ~/apps/car-repair/node_modules ~/apps/next-car-repair
	@# Only run npm install when the lockfile changed; skips the slow linking step on code-only deploys.
	@# A failed npm install aborts the deploy: the app is still running the current version at this point.
	@# node_modules/.bin is removed first so npm recreates every command link; install scripts such as
	@# better-sqlite3's run prebuild-install from there and fall back to a very slow compile if it is broken.
	if ! diff -q ~/apps/car-repair/package-lock.json ~/apps/next-car-repair/package-lock.json > /dev/null 2>&1; then \
		echo "package-lock.json changed — running npm install"; \
		rm -rf ~/apps/next-car-repair/node_modules/.bin; \
		cd ~/apps/next-car-repair && npm install --omit=dev; \
	else \
		echo "package-lock.json unchanged — skipping npm install"; \
	fi
	@# Stop the app so no writes happen between copying and migrating the database.
	@# Falls back silently (-) if the app is not running yet (first deploy).
	-pm2 stop car-repair
	@# Carry over files from the current install.
	-cp ~/apps/car-repair/.env ~/apps/next-car-repair
	-cp ~/apps/car-repair/production.db ~/apps/next-car-repair
	-cp ~/apps/car-repair/app.log ~/apps/next-car-repair
	@# Migrate the copied database (node:sqlite is still experimental in Node 22; its warning is hidden).
	@# The current install keeps the unmigrated original,
	@# so on failure the old version is restarted unchanged.
	cd ~/apps/next-car-repair && node --disable-warning=ExperimentalWarning scripts/1970-01-01-migrate.js --db ./production.db --migrations ./prisma/migrations \
		|| (echo "Migration failed — restarting the previous version"; pm2 start car-repair; exit 1)
	rm -rf ~/apps/backup-car-repair
	-mv ~/apps/car-repair ~/apps/backup-car-repair
	mv ~/apps/next-car-repair ~/apps/car-repair
	pm2 startOrRestart ~/apps/deployment-car-repair/pm2.config.js
	pm2 save

revert:
	rm -rf ~/apps/next-car-repair
	-mv ~/apps/car-repair ~/apps/next-car-repair
	mv ~/apps/backup-car-repair ~/apps/car-repair
	pm2 startOrRestart ~/apps/deployment-car-repair/pm2.config.js
	pm2 save
