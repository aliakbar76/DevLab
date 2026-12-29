# DevLab

DevLab is a **baseline educational software engineering laboratory** — a realistic but intentionally incomplete project management application used to teach real-world engineering topics through independent YouTube episodes.

This is **not** a complete SaaS product. Authentication, caching, queues, observability, and many other production concerns are deliberately left for future episodes.

## Technology stack

- **Monorepo:** pnpm workspaces + Turborepo + TypeScript
- **Web / Admin:** Next.js App Router, React, Tailwind CSS, TanStack Query
- **API:** NestJS + Fastify, Zod contracts via `nestjs-zod`, OpenAPI/Swagger
- **Database:** PostgreSQL + Prisma
- **Rate limiting:** Redis-backed Sliding Window Log

## Requirements

- Node.js 20+
- pnpm 9+ (tested with pnpm 12)
- Docker (for local PostgreSQL and Redis)

## Quick start

```bash
# 1. Install dependencies
pnpm install

# 2. Configure environment
cp .env.example .env
cp .env packages/database/.env
cp .env apps/api/.env
cp .env apps/web/.env.local
cp .env apps/admin/.env.local

# 3. Start PostgreSQL (host 5434) and Redis (127.0.0.1:6380)
pnpm docker:up

# 4. Generate Prisma client, migrate, and seed
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# 5. Start all apps (web :3000, admin :3001, api :3500)
pnpm dev
```

## Environment

See [`.env.example`](.env.example).

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Primary PostgreSQL connection |
| `TEST_DATABASE_URL` | Smoke-test database |
| `REDIS_URL` | Redis for distributed rate limiting |
| `TEST_REDIS_URL` | Redis database for API tests |
| `RATE_LIMIT_HMAC_SECRET` | Dedicated secret for pseudonymizing rate limit keys |
| `TRUSTED_PROXY_CIDRS` | Proxies allowed to set `X-Forwarded-For` (empty by default) |
| `API_PORT` | API listen port (default `3500`) |
| `IDENTITY_MODE` | Must be `demo` locally; refused in production |
| `NEXT_PUBLIC_API_URL` | Frontend API base URL |

## Applications

| App | Port | Package |
| --- | --- | --- |
| Web | 3000 | `@devlab/web` |
| Admin | 3001 | `@devlab/admin` |
| API | 3500 | `@devlab/api` |
| PostgreSQL | 5434→5432 | Docker Compose (host 5434 → container 5432) |
| Redis | 6380→6379 | Docker Compose (loopback only) |

API docs: [http://localhost:3500/docs](http://localhost:3500/docs)

> Note: `3500` avoids the `4000`-`5000` range that Windows Hyper-V/WinNAT often reserves. Override with `API_PORT` / `NEXT_PUBLIC_API_URL` if needed.

## Common commands

```bash
pnpm install          # Install workspace dependencies
pnpm docker:up        # Start PostgreSQL and Redis
pnpm docker:down      # Stop PostgreSQL and Redis
pnpm db:generate      # Prisma generate
pnpm db:migrate       # Create/apply migrations (dev)
pnpm db:seed          # Seed the small baseline dataset (also used by E2E)
pnpm db:seed:demo     # Upsert the richer local demo dataset
pnpm db:seed:demo:reset  # Wipe and reseed the approved local demo database only
pnpm dev              # Start all apps
pnpm build            # Build all packages/apps
pnpm lint             # Lint
pnpm typecheck        # TypeScript checks
pnpm test             # Unit and integration tests (needs PostgreSQL and Redis)
pnpm e2e:rate-limit   # Playwright rate limiting suite
```

## Repository structure

```text
apps/
  web/                 End-user project management UI
  admin/               Local development dashboard
  api/                 NestJS REST API
packages/
  database/            Prisma schema, migrations, seed
  contracts/           Shared Zod schemas and types
  ui/                  Shared UI primitives and theme
  typescript-config/   Shared TSConfig bases
  auth/                Shared auth store, API client, login/register UI
  eslint-config/       Shared ESLint configs
infrastructure/docker/ Local PostgreSQL and Redis Compose stacks
docs/                  Architecture, conventions, episodes, baseline scope
```

## Authentication

Phase 1 uses username/email + password login with short-lived JWT access tokens.

- Web: `/login`, `/register`
- Admin: `/login` (requires `isAdmin`; seed user `ava.chen`)
- API: `Authorization: Bearer <access_token>`
- Seed password: `DEV_SEED_PASSWORD` (development/test only)
- Tokens stay in memory; a full reload requires signing in again
- See [docs/episodes/authentication/README.md](docs/episodes/authentication/README.md)

## Rate limiting

The API enforces distributed rate limits in Redis. See [docs/architecture/RATE_LIMITING.md](docs/architecture/RATE_LIMITING.md).

## Documentation

- [Architecture overview](docs/architecture/OVERVIEW.md)
- [Rate limiting](docs/architecture/RATE_LIMITING.md)
- [Development conventions](docs/development/CONVENTIONS.md)
- [Design system](docs/design-system/README.md)
- [Internationalization](docs/i18n/README.md)
- [Demo data](docs/demo-data/README.md)
- [Design review captures](docs/design-review/README.md)
- [Persian quick start](docs/fa/QUICKSTART.md)
- [Episode branching workflow](docs/episodes/README.md)
- [Baseline scope](docs/BASELINE_SCOPE.md)
- [Baseline report](docs/DEVLAB_BASELINE_REPORT.md)

## License

Educational project — use and adapt for teaching.
