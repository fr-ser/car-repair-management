.PHONY: *

help: ## Show help
	@echo "Available commands:"
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-25s\033[0m %s\n", $$1, $$2}'

install-all: ## install all the dependencies for both BE and FE
	./check-prereqs.sh
	npm install
	cd backend && npm install
	cd frontend && npm install

start-be: ## start BE locally
	@$(MAKE) --directory backend start

start-fe: ## start FE locally
	cd frontend && npm run dev

# this command is used by playwright to start all services for testing
start-playwright-services:
	@$(MAKE) --directory backend setup-clean-test-database
	cd backend && npx dotenv -e .env.test tsx prisma/seed/playwright.ts
	cd backend && DISABLE_REQUEST_LOGGING=false CONFIG_PATH=.env.test node dist/main

format-all: ## Format files in root, backend, and frontend
	npx eslint --fix
	cd backend && npm run format
	cd frontend && npm run format

test-all: ## run all tests across all levels
	cd frontend && npm run test
	@$(MAKE) --directory backend test
	@$(MAKE) test-e2e

test-e2e: ## run playwright e2e tests
	cd backend && npx dotenv -e .env.test prisma generate
	cd frontend && npm run build -- --mode test
	cd backend && npm run build
	npx playwright test

test-e2e-dev: ## run playwright UI tests against the running development instance
	CONFIG_PATH=./backend/.env.development PLAYWRIGHT_PORT=5173 npx playwright test --ui

build-all: ## build backend and frontend for production
	@# Vite bakes the VITE_* values of frontend/.env.production into the bundle at build time.
	@test -f frontend/.env.production || (echo "frontend/.env.production not found!" && exit 1)
	cd backend && npx dotenv -e .env.test prisma generate
	cd backend && npm run build
	cd frontend && npm run build
	mkdir -p backend/dist/static
	cp -r frontend/dist/. backend/dist/static

deploy-build: test-all build-all deploy-upload ## build, test, and upload to production machine
	@echo ""
	@echo "To replace the old version run "
	@echo ""
	@echo "make deploy-upgrade"

deploy-upload: ## upload an existing build (see build-all) to the production machine
	ssh -p $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS} 'mkdir -p ~/apps/next-car-repair'
	rsync -az -e "ssh -p $${SSH_PORT}" ./backend/dist/ $${SSH_USER}@$${SSH_ADDRESS}:~/apps/next-car-repair/dist
	rsync -az -e "ssh -p $${SSH_PORT}" ./backend/package.json ./backend/package-lock.json $${SSH_USER}@$${SSH_ADDRESS}:~/apps/next-car-repair/
	rsync -az -e "ssh -p $${SSH_PORT}" ./backend/scripts/ $${SSH_USER}@$${SSH_ADDRESS}:~/apps/next-car-repair/scripts
	rsync -az -e "ssh -p $${SSH_PORT}" ./deployment-car-repair/ $${SSH_USER}@$${SSH_ADDRESS}:~/apps/deployment-car-repair

deploy-dry-run: ## check SSH access and list what an upload would change compared to the live version (changes nothing)
	ssh -p $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS} 'test -d ~/apps/car-repair && test -d ~/apps/deployment-car-repair'
	rsync -azn --itemize-changes -e "ssh -p $${SSH_PORT}" ./backend/dist/ $${SSH_USER}@$${SSH_ADDRESS}:~/apps/car-repair/dist
	rsync -azn --itemize-changes -e "ssh -p $${SSH_PORT}" ./backend/package.json ./backend/package-lock.json $${SSH_USER}@$${SSH_ADDRESS}:~/apps/car-repair/
	rsync -azn --itemize-changes -e "ssh -p $${SSH_PORT}" ./backend/scripts/ $${SSH_USER}@$${SSH_ADDRESS}:~/apps/car-repair/scripts
	rsync -azn --itemize-changes -e "ssh -p $${SSH_PORT}" ./deployment-car-repair/ $${SSH_USER}@$${SSH_ADDRESS}:~/apps/deployment-car-repair
	ssh -p $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS} 'cd ~/apps/deployment-car-repair && make -n update'

deploy-upgrade: ## update the application on the production machine (causes downtime)
	ssh -p $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS} 'cd ~/apps/deployment-car-repair && make update'

deploy-revert: ## roll back to the previous version on the production machine (causes downtime)
	ssh -p $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS} 'cd ~/apps/deployment-car-repair && make revert'

deploy-ssh: ## open SSH terminal on production machine
	ssh -p $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS}

deploy-router: ## open Fritz!Box UI via SSH tunnel (set ROUTER_ADDRESS, e.g. 192.168.178.1)
	@echo "Tunnelling to Fritz!Box at $${ROUTER_ADDRESS} via $${SSH_USER}@$${SSH_ADDRESS}:$${SSH_PORT}"
	@echo "Open http://fritz.box:8080 in your browser (requires '127.0.0.1 fritz.box' in /etc/hosts)"
	ssh -p $${SSH_PORT} -L 8080:$${ROUTER_ADDRESS}:80 $${SSH_USER}@$${SSH_ADDRESS} -N

deploy-script: ## copy backend scripts to the production machine
	rsync -az -e "ssh -p $${SSH_PORT}" ./backend/scripts/ $${SSH_USER}@$${SSH_ADDRESS}:~/apps/car-repair/scripts

deploy-log-to-local: ## copy the production log to the local machine
	scp -P $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS}:~/apps/car-repair/app.log ./app.log

deploy-database-to-local: ## copy the production database to the local machine
	scp -P $${SSH_PORT} $${SSH_USER}@$${SSH_ADDRESS}:~/apps/car-repair/production.db ./backend/production.db

deploy-database-to-remote: ## copy the local database to the production machine
	scp -P $${SSH_PORT} ./backend/production.db $${SSH_USER}@$${SSH_ADDRESS}:~/apps/car-repair/production.copy.db
