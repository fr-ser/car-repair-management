---
name: testing-local
description: Patterns about writing and running tests in this project.
---

# Testing skill

Use this when writing, updating, or reviewing tests in this project.

## Step 1 — Read the vitest config before writing tests

Always read the relevant config before writing or modifying test files:

- Backend unit/e2e: `backend/vitest.config.mts`
- Frontend unit: `frontend/vitest.config.ts` + `frontend/test/vitest.setup.ts`
- Playwright e2e: `playwright.config.ts`

This tells you what is already auto-configured so you don't add redundant boilerplate.

---

## Current config facts (as of last audit)

When you notice a difference between the current configurations and the summary below, update this file to reflect the new patterns.

### Backend — `backend/vitest.config.mts`

- **No `globals: true`** → must import everything from `'vitest'` explicitly:
  ```ts
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  ```
- **`clearMocks: true`, `restoreMocks: true`, `unstubGlobals: true`** → before each test, mock call history is cleared, `vi.spyOn` spies are restored and `vi.stubGlobal` stubs are undone.
  Do not call `vi.clearAllMocks()`, `mockRestore()`, `vi.restoreAllMocks()` or `vi.unstubAllGlobals()` yourself, and do not wrap spies in `try`/`finally`.
  Implementations set with `mockResolvedValue` etc. on `vi.fn()` mocks are kept, so set the defaults a test relies on in `beforeEach`.
  Spies created in `beforeAll` or at module level are restored before the first test; create them in `beforeEach` or in the test.
- `execArgv` hides the `ExperimentalWarning` of `node:sqlite` in Node.js 22
- Env stubs (`vi.stubEnv`) are not undone automatically.
- The Nest logger prints nothing in tests (`src/test-setup.ts`); spy on `Logger.prototype` only to assert on log calls.
- Test file pattern: `**/*.{spec,e2e-spec}.[jt]s`
- E2e tests require `--no-file-parallelism` flag
- `.env.test` is loaded by the npm scripts (`dotenv-cli -e .env.test`), not by the Vitest config: run tests through `npm run test:unit` / `npm run test:e2e` or prefix `npx dotenv-cli -e .env.test --` (see below).
- **Backend e2e tests** (`test/*.e2e-spec.ts`) call `setupTestApp()` from `test/helpers.ts` once inside their `describe`.
  It starts the app, points pactum at it, empties the database before each test (`{ resetDb: false }` skips that) and closes the app afterwards.
  Use `app.asUser()` / `app.asAdministration()` / `app.asDiagnostics()` for a pactum request with the login cookie of that role, `pactum.spec()` for an anonymous one, and `app.prisma`, `app.env(name)` and `app.get(Service)` for everything else.

### Frontend — `frontend/vitest.config.ts`

- **`globals: true`**, but the type check in `npm run build` (`tsc -b`) does not know the globals → always import `describe`, `it`, `expect`, `vi`, `beforeEach` etc. from `'vitest'`, like the existing tests
- **`clearMocks: true`, `restoreMocks: true`, `unstubGlobals: true`** → same as the backend: no manual `vi.clearAllMocks()`, `vi.restoreAllMocks()` or `vi.unstubAllGlobals()`
- `setupFiles: './test/vitest.setup.ts'` auto-imports `@testing-library/jest-dom/vitest` matchers; do not import them again in test files
- Wait with `waitFor` / `findBy...` of `@testing-library/react`, not with `vi.waitFor`, which makes React warn about updates outside of `act(...)`
- Test file pattern: `src/**/*.test.{ts,tsx}`

### Playwright — `playwright.config.ts`

- `fullyParallel: true` + default workers locally → multiple test files share the single test DB concurrently
- **Consequence**: never assert on absolute row counts across the whole table. Use `filter({ hasText: uniqueTitle })` to target only records created in the current test.
- The `setup` project (`tests/e2e/auth.setup.ts`) logs in once through the login page and saves the cookie to `playwright/.auth/` (gitignored); all other tests start logged in, so do not log in again in a test
- `tests/e2e/helpers.ts` has `selectOption` (autocomplete), `deleteRow` (delete button + confirmation) and `fillNewOrder`
- Never wait with `page.waitForTimeout`; web-first assertions such as `toHaveText` and actions such as `click` wait by themselves
- `reuseExistingServer: !process.env.CI` → locally Playwright uses a test server that is already running and starts one otherwise; it does not build the app (see `make test-e2e`)
- In CI: `workers: 1` (sequential), `retries: 2`

---

## Running tests

```bash
# Backend unit (single file)
cd backend && npx dotenv-cli -e .env.test -- vitest run src/path/to/file.spec.ts

# Backend e2e (single file; needs a migrated test DB: make setup-clean-test-database)
cd backend && npx dotenv-cli -e .env.test -- vitest run test/auth.e2e-spec.ts --no-file-parallelism

# Backend all tests (lint, type check, unit, e2e)
cd backend && make test

# Frontend unit (single file)
cd frontend && npx vitest run src/path/to/file.test.tsx

# Frontend all tests (lint + unit)
cd frontend && npm run test

# Playwright (single spec, after a build: see make test-e2e)
npx playwright test tests/e2e/foo.spec.ts

# Playwright (all, builds first)
make test-e2e

# All tests
make test-all
```

---

## Snapshot tests

**Never regenerate snapshots without explicit user confirmation.** If snapshots are failing and regeneration seems like the fix, stop and ask first. Snapshots represent intentional baselines — silently overwriting them defeats their purpose.

---

## Patterns to follow

- Look at an existing test file in the same layer (unit/e2e/playwright) before writing a new one — match its import style, structure, and mock setup.
- Backend unit tests use `vi.fn()` mocks on a `mockPrisma` object injected into the service under test.
- Playwright tests start logged in (see the `setup` project above); credentials come from `tests/e2e/config.ts`.
- All test-level strings (descriptions, seed data, mock values) must be in English (see Language rule in AGENTS.md).

