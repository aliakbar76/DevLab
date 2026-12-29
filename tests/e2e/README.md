# `@devlab/e2e` — Playwright end-to-end tests

Isolated Playwright suite for DevLab. Prefer root commands:

```bash
pnpm e2e:install
pnpm e2e:smoke
pnpm e2e
pnpm e2e:rate-limit
```

The orchestrator starts isolated PostgreSQL (5435) and Redis (6381). `pnpm e2e:rate-limit` uses the low quotas in `config/rate-limit.ts`.

See [docs/testing/PLAYWRIGHT_E2E_GUIDE.md](../../docs/testing/PLAYWRIGHT_E2E_GUIDE.md).
