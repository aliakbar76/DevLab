# Architecture overview

## Purpose

DevLab is a monorepo laboratory for teaching software engineering. The baseline prioritizes clear boundaries and replaceable seams over completeness.

## High-level system

```text
┌────────────┐   ┌─────────────┐
│  web:3000  │   │ admin:3001  │
└─────┬──────┘   └──────┬──────┘
      │  REST + Authorization: Bearer
      └──────────┬───────┘
                 ▼
          ┌────────────┐
          │  api:3500  │
          └─────┬──────┘
                ▼
       ┌─────────────────┐
       │ PostgreSQL host:5434 → container:5432 │
       └─────────────────┘
       Redis 127.0.0.1:6380 (rate limiting state)
```

## Application boundaries

| App | Responsibility | Not responsible for |
| --- | --- | --- |
| `web` | Membership-scoped project/task UX, login/register | Admin aggregates |
| `admin` | Admin-gated ops dashboard (`isAdmin`) | Non-admin workspace UX |
| `api` | REST resources, JWT auth, membership checks | Background jobs, caching |

Apps never import each other.

## Shared packages

| Package | Role |
| --- | --- |
| `@devlab/contracts` | Single source of truth for Zod schemas and inferred types |
| `@devlab/database` | Prisma schema, migrations, seed, client export |
| `@devlab/auth` | Shared Zustand auth store, API client, login/register forms |
| `@devlab/ui` | Shared primitives, theme tokens, light/dark styles |
| `@devlab/typescript-config` | Shared compiler bases |
| `@devlab/eslint-config` | Shared lint configs |

## Database relationships

```text
User 1──* ProjectMembership *──1 Project 1──* Task
User 1──* Task (optional assignee)
```

- Unique membership per `(userId, projectId)`
- Deleting a project cascades memberships and tasks
- Assignee is optional; clearing a user sets assignee to null

## Identity seam

```text
Authorization: Bearer <jwt>
    → JwtAuthGuard (APP_GUARD)
    → AccessTokenService verify (requires sid)
    → AuthSession assertActive (expiry/revocation)
    → CurrentUser + sessionId on request
    → Controllers/services (+ AdminGuard when required)
```

Refresh credentials use app-scoped HttpOnly cookies (`devlab_web_refresh` / `devlab_admin_refresh`, Path=/auth) plus generation-bound `X-CSRF-Token`. Refresh tokens rotate on every successful refresh. See `docs/episodes/refresh-token/README.md`.

Public routes (`/health`, `/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/csrf`) opt out with `@Public()`.

## Membership boundaries

Every project and task read/write path asserts membership for the authenticated user, including direct resource access (`GET /projects/:id`, `GET /tasks/:id`). Unauthorized access returns **404** to avoid leaking resource existence. This is intentionally not RBAC.

## API communication

Frontends use `@devlab/auth` `apiRequest` (credentials + single-flight refresh) plus TanStack Query hooks. Contracts are shared Zod schemas from `@devlab/contracts`. The API validates requests with `ZodValidationPipe` / `createZodDto` so frontend and backend share one validation source.

## Rate limiting

The API enforces IP, user, identifier, account, and session quotas with a Redis-backed Sliding Window Log. See [RATE_LIMITING.md](./RATE_LIMITING.md).

## Error handling

API errors share a typed envelope with stable codes and `requestId`. Clients map codes to i18n and choose field, page, toast, or modal presentation. See [ERROR_HANDLING.md](./ERROR_HANDLING.md).

## Extensibility without premature features

The baseline leaves hooks for future episodes (auth, indexing, caching, queues, observability) but does not stub those systems. Prefer deleting or replacing the demo identity adapter over accumulating unused abstractions.
