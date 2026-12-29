# Playwright E2E Guide — DevLab

## What is Playwright?

Playwright is a browser automation library for end-to-end testing. It drives real Chromium, Firefox, and WebKit browsers and can also issue HTTP requests against APIs.

## What is E2E testing?

End-to-end tests exercise the full stack the way a user (or client) does:

**Browser → Next.js Web/Admin → NestJS API → PostgreSQL**

They differ from:

- **Unit tests** — isolated functions/classes
- **Integration tests** — a few modules together (for example API Vitest smoke with Fastify inject)

## Why E2E matters here

DevLab teaches professional engineering. E2E tests catch regressions that unit tests miss: wiring mistakes, cache invalidation gaps, membership leaks, and UI persistence bugs.

## Architecture

| Piece | Location |
| ----- | -------- |
| Workspace package | `tests/e2e` (`@devlab/e2e`) |
| Orchestrator | `tests/e2e/scripts/orchestrate.ts` |
| Config / DB guard | `tests/e2e/config/` |
| Fixtures / factories | `tests/e2e/fixtures/`, `tests/e2e/factories/` |
| Specs | `tests/e2e/specs/{smoke,beginner,web,admin,api,authorization,resilience,cross-browser}` |
| Isolated Postgres | `infrastructure/docker/docker-compose.e2e.yml` (port **5435**, DB **`devlab_e2e`**, role **`devlab_e2e`**) |
| App ports | Web **3110**, Admin **3111**, API **4500** |
| Env template | `.env.e2e.example` → copy to `.env.e2e` |

### Startup sequence (orchestrator)

1. Validate E2E env + exclusive lock  
2. Start E2E PostgreSQL and Redis  
3. Wait for readiness  
4. Verify connected DB identity (`current_database`, `current_user`)  
5. Prisma migrate  
6. Deterministic seed  
7. Start API  
8. Verify `/health/ready` + seeded projects  
9. Start Web + Admin  
10. Verify frontend HTML readiness  
11. Run Playwright  

Playwright does **not** own this lifecycle when `E2E_ORCHESTRATED=1`.

### Database isolation

Destructive operations call `assertApprovedE2eDatabaseUrl` first. The guard checks hostname, port, exact database name, credentials, and `E2E_ENV_MARKER`. Unit tests live in `tests/e2e/config/database-guard.test.ts` (no live connection to development databases).

### Rate limiting

Each run uses its own Redis key prefix. Regression suites use the generous `E2E_RATE_LIMIT` quota. `pnpm e2e:rate-limit` applies the low quotas in `tests/e2e/config/rate-limit.ts`, runs serially, and clears the run's keys before each test.

### Test data namespaces

Owned data is tagged with runId, project, worker, testId, retry, and repeat indexes (`helpers/namespace.ts`). Cleanup deletes only owned IDs. An exclusive file lock (`.tmp/e2e.lock`) prevents two independent E2E runs from sharing ports/DB lifecycle.

### Identity

Web: fixture sets `localStorage['devlab.demoUserId']` before first navigation on the trusted origin.  
API: `x-demo-user-id` header via `APIRequestContext`.  
Admin: hardcoded Ava — do not invent authorization.

Demo identity is **not** production authentication. See [AUTHORIZATION_MATRIX.md](./AUTHORIZATION_MATRIX.md).

### Playwright projects

Non-overlapping `testMatch` globs. Default `pnpm e2e` selects smoke, beginner, web, admin, api, authorization, resilience (Chromium). Cross-browser, prod-smoke, and rate-limit are opt-in.

### Persistence checks

Critical mutation tests: UI action → visible assert → reload/fresh context → re-assert → optional API check.

## Commands (from monorepo root)

```bash
pnpm e2e:install          # install browser binaries
pnpm e2e:db:up            # start E2E Postgres and Redis only
pnpm e2e:db:down          # stop E2E Postgres and Redis only (does not touch dev compose)
pnpm e2e:guard            # unit-test the database URL guard
pnpm e2e:list             # list selected tests
pnpm e2e:smoke
pnpm e2e
pnpm e2e:web
pnpm e2e:admin
pnpm e2e:api
pnpm e2e:authorization
pnpm e2e:rate-limit
pnpm e2e:cross-browser
pnpm e2e:headed
pnpm e2e:ui
pnpm e2e:debug
pnpm e2e:repeat
pnpm e2e:report
pnpm e2e:smoke:prod       # build apps, then smoke against artifacts
```

Evidence directories: pass `--evidence=<label>` to the orchestrator (used by verification runs).

## Beginner example

`tests/e2e/specs/beginner/beginner-project-create.spec.ts` — create a project through the UI with clear `test.step` blocks.

## Debugging

```bash
pnpm e2e:report
pnpm --filter @devlab/e2e exec playwright show-trace <trace.zip>
```

Artifacts: screenshots, video, and traces on failure under `tests/e2e/test-results/` or `tests/e2e/evidence/<label>/`.

## Adding a new test

1. Choose the correct `specs/<suite>/` folder (controls Playwright project selection).  
2. Import `test` / `expect` from `fixtures`.  
3. Prefer `getByRole` / `getByLabel`.  
4. For mutations, assert after reload.  
5. Use factories for setup data you are not testing; use the UI/API for the behavior under test.  
6. Run `pnpm e2e:list` to confirm project selection.

## N/A in current baseline

Task title/description edit UI, task filter controls, admin CRUD, mobile nav, real auth/RBAC, membership invite UI.

## Troubleshooting

| Symptom | Likely cause |
| ------- | ------------ |
| Unsafe database configuration | Wrong `.env.e2e` / missing marker |
| Another E2E run is active | Stale or live `.tmp/e2e.lock` |
| Port conflict | Something already on 3110/3111/4500/5435 — stop it manually |
| `listen EACCES` on the API port | Windows reserved the port; change `API_PORT`, `API_URL`, and `NEXT_PUBLIC_API_URL` in `.env.e2e` |
| Seeded project missing | Migrate/seed failed or wrong API process |
| Identity wrong on web | Fixture must set localStorage before navigation |
