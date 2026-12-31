.PHONY: *

# Connection to the production machine, built from the SSH_USER, SSH_ADDRESS and SSH_PORT env vars.
# CI instead sets SSH_HOST to an alias from ~/.ssh/config, so no connection details end up in env vars or logs.
SSH_HOST ?= $(SSH_USER)@$(SSH_ADDRESS)
SSH_CMD = ssh $(if $(SSH_PORT),-p $(SSH_PORT))
SCP_CMD = scp $(if $(SSH_PORT),-P $(SSH_PORT))

help: ## Show help
	@echo "Available commands:"
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-25s\033[0m %s\n", $$1, $$2}'

install-all: ## install all the dependencies for both BE and FE
	npm install
	cd backend && npm install
	cd frontend && npm install
	@# downloads the browser build that the installed Playwright version expects (no-op if present)
	npx playwright install chromium

start-be: ## start BE locally
	@$(MAKE) --directory backend start

start-fe: ## start FE locally
	cd frontend && npm run dev

# this command is used by playwright to start all services for testing
start-playwright-services:
	@$(MAKE) --directory backend setup-clean-test-database
	cd backend && npx dotenv-cli -e .env.test tsx prisma/seed/playwright.ts
	cd backend && DISABLE_REQUEST_LOGGING=false CONFIG_PATH=.env.test node dist/main

lint-all: ## run linting across root, backend, and frontend
	npm run lint
	cd backend && npm run lint
	cd frontend && npm run lint

format-all: ## Format files in root, backend, and frontend
	npm run format
	cd backend && npm run format
	cd frontend && npm run format

test-all: ## run all tests across all levels
	cd frontend && npm run test
	@$(MAKE) --directory backend test
	npm run test
	@$(MAKE) test-e2e

test-e2e: ## run playwright e2e tests
	cd backend && npx dotenv-cli -e .env.test prisma generate
	cd frontend && npm run build -- --mode test
	cd backend && npm run build
	npm run test:e2e

# Without a window system (e.g. WSL without WSLg) pass PLAYWRIGHT_UI_ARGS=--ui-host=0.0.0.0 and open the printed URL.
PLAYWRIGHT_UI_ARGS ?= --ui

test-e2e-dev: ## run playwright UI tests against the running development instance
	CONFIG_PATH=./backend/.env.development PLAYWRIGHT_PORT=5173 npm run test:e2e -- $(PLAYWRIGHT_UI_ARGS)

build-all: ## build backend and frontend for production
	@# Vite bakes the VITE_* values of frontend/.env.production into the bundle at build time.
	@test -f frontend/.env.production || (echo "frontend/.env.production not found!" && exit 1)
	cd backend && npx dotenv-cli -e .env.test prisma generate
	cd backend && npm run build
	cd frontend && npm run build
	mkdir -p backend/dist/static
	cp -r frontend/dist/. backend/dist/static
	@# Record what was built, so the deployed version can be compared with the repository (make deploy-read-version).
	@{ \
		echo "commit=$$(git rev-parse HEAD)"; \
		echo "branch=$$(git rev-parse --abbrev-ref HEAD)"; \
		echo "uncommitted_changes=$$(if [ -z "$$(git status --porcelain)" ]; then echo no; else echo yes; fi)"; \
		echo "built_at=$$(date -u +%Y-%m-%dT%H:%M:%SZ)"; \
	} > backend/dist/build-info.txt

deploy-build: test-all deploy-build-no-test ## build, test, and upload to production machine
	@echo ""
	@echo "To replace the old version run "
	@echo ""
	@echo "make deploy-upgrade"

deploy-build-no-test: ## build and upload to production machine, without tests
	$(MAKE) build-all
	$(MAKE) deploy-upload

deploy-upload: ## upload an existing build (see build-all) to the production machine
	@# Start from an empty folder, so nothing from an earlier upload or a reverted install is left behind.
	$(SSH_CMD) $(SSH_HOST) 'rm -rf ~/apps/next-car-repair && mkdir -p ~/apps/next-car-repair/prisma'
	@# The upload brings the fail2ban configuration, and fail2ban does not start if the log of a jail is missing.
	$(SSH_CMD) $(SSH_HOST) 'mkdir -p ~/apps/data/car-repair/logs && touch ~/apps/data/car-repair/logs/app.log'
	rsync -az -e "$(SSH_CMD)" ./backend/dist/ $(SSH_HOST):~/apps/next-car-repair/dist
	rsync -az -e "$(SSH_CMD)" ./backend/package.json ./backend/package-lock.json $(SSH_HOST):~/apps/next-car-repair/
	rsync -az -e "$(SSH_CMD)" ./backend/scripts/ $(SSH_HOST):~/apps/next-car-repair/scripts
	rsync -az -e "$(SSH_CMD)" ./backend/prisma/migrations/ $(SSH_HOST):~/apps/next-car-repair/prisma/migrations
	rsync -az -e "$(SSH_CMD)" ./deployment-car-repair/ $(SSH_HOST):~/apps/deployment-car-repair

deploy-read-version: ## read the deployed version from the production machine and the commits on main that are not deployed yet
	@info=$$($(SSH_CMD) $(SSH_HOST) 'cat ~/apps/car-repair/dist/build-info.txt') && \
		echo "$$info" && \
		git fetch -q origin main && \
		echo "" && \
		echo "Commits on main that are not deployed:" && \
		git --no-pager log --oneline "$$(echo "$$info" | sed -n 's/^commit=//p')..origin/main"

deploy-upgrade: ## update the application and run pending database migrations on the production machine (causes downtime)
	$(SSH_CMD) $(SSH_HOST) 'cd ~/apps/deployment-car-repair && make update'

deploy-revert: ## roll back to the previous version on the production machine (causes downtime)
	$(SSH_CMD) $(SSH_HOST) 'cd ~/apps/deployment-car-repair && make revert'

deploy-ssh: ## open SSH terminal on production machine
	$(SSH_CMD) $(SSH_HOST)

deploy-router: ## open Fritz!Box UI via SSH tunnel (set ROUTER_ADDRESS, e.g. 192.168.178.1)
	@echo "Tunnelling to Fritz!Box at $${ROUTER_ADDRESS} via $(SSH_HOST)"
	@echo "Open http://fritz.box:8080 in your browser (requires '127.0.0.1 fritz.box' in /etc/hosts)"
	$(SSH_CMD) -L 8080:$${ROUTER_ADDRESS}:80 $(SSH_HOST) -N

deploy-script: ## copy backend scripts to the production machine
	rsync -az -e "$(SSH_CMD)" ./backend/scripts/ $(SSH_HOST):~/apps/car-repair/scripts

deploy-log-to-local: ## copy the production log to the local machine
	@# oldest first; the old errors and the rotated log do not exist before the first rotations
	$(SSH_CMD) $(SSH_HOST) 'cd ~/apps/data/car-repair/logs && { cat app.log.errors app.log.1 2>/dev/null || true; cat app.log; }' > ./app.log

deploy-database-to-local: ## copy the production database to the local machine
	$(SCP_CMD) $(SSH_HOST):~/apps/data/car-repair/production.db ./backend/production.db

deploy-database-to-remote: ## copy the local database to the production machine
	$(SCP_CMD) ./backend/production.db $(SSH_HOST):~/apps/data/car-repair/production.copy.db
