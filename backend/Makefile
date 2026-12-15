.PHONY: *

help: ## Show help
	@echo "Available make commands:"
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-15s\033[0m %s\n", $$1, $$2}'

	@echo "Available npm commands:"
	@npm run

# Must match LOG_FILE_PATH in .env.development, so the debug page and /api/logs have logs to show locally
DEV_LOG_FILE := car-repair-dev.log

start: ## starts the BE server (output is also appended to the dev log file)
	npm run start:dev 2>&1 | tee -a $(DEV_LOG_FILE)

setup-clean-test-database: ## (re)create a clean test database
	rm -f test.db
	npx dotenv -e .env.test prisma migrate dev

test: ## runs all tests
	npx dotenv -e .env.test prisma generate
	npm run test:unit
	npm run lint
	npx tsc --noEmit
	@$(MAKE) setup-clean-test-database
	npm run test:e2e

run-prisma-studio: ## start prisma studio
	npx dotenv -e .env.development prisma studio

db-create-migration: ## create prisma client and migrate DB
	npx dotenv -e $${CONFIG_PATH:-.env.development} prisma migrate dev

# Login cookie of the trigger commands (ignored by git)
SESSION_COOKIE_FILE := car-repair-session.txt

_login: ## (internal) authenticate and store session cookie
	@curl -s -c $(SESSION_COOKIE_FILE) \
		-X POST http://localhost:8080/api/auth/sign-in \
		-H "Content-Type: application/json" \
		-d '{"userName":"admin","password":"local"}' > /dev/null

_trigger: ## (internal) POST to a trigger endpoint; usage: make _trigger TASK=backup
	@curl -s -o /dev/null -w "%{http_code}" \
		-b $(SESSION_COOKIE_FILE) \
		-X POST http://localhost:8080/api/daily-tasks/trigger/$(TASK)
	@echo ""

task-backup: _login ## manually trigger backup (requires running dev server)
	@$(MAKE) _trigger TASK=backup

task-birthday: _login ## manually trigger birthday reminders (requires running dev server)
	@$(MAKE) _trigger TASK=birthday

task-tuev: _login ## manually trigger TÜV reminders (requires running dev server)
	@$(MAKE) _trigger TASK=tuev

task-dyndns: _login ## manually trigger the dynamic DNS update (requires running dev server, DYNDNS_API_KEY and DYNDNS_HOST)
	@$(MAKE) _trigger TASK=dyndns

db-init: ## initialise a new dev database
	rm -f ./dev.db
	npx dotenv -e .env.development prisma migrate dev
	npx dotenv -e .env.development tsx prisma/seed/dev.ts

generate-pdf-snapshots: ## generate PDF snapshot files for tests
	npx dotenv -e .env.test tsx src/documents/generate-snapshot-pdfs.ts

dropbox-refresh-token: ## get a Dropbox refresh token (requires DROPBOX_CLIENT_ID and DROPBOX_CLIENT_SECRET)
	node scripts/1970-01-01-dropbox-get-refresh-token.js
