# Distributed rate limiting

DevLab enforces request quotas with an exact Sliding Window Log stored in Redis. Every API replica reads and writes the same Redis state, so limits hold across replicas and restarts.

## Architecture

| Component                   | Location                                     | Responsibility                                                       |
| --------------------------- | -------------------------------------------- | -------------------------------------------------------------------- |
| Policy definitions          | `apps/api/src/config/rate-limit-policies.ts` | Stable policy IDs, dimensions, stages, defaults, production ceilings |
| Configuration               | `apps/api/src/config/env.ts`                 | Validated Redis, proxy, and quota settings                           |
| `RedisService`              | `apps/api/src/redis/`                        | Shared connection, timeouts, reconnect backoff, shutdown             |
| `RedisRateLimitStorage`     | `apps/api/src/rate-limit/`                   | Runs the Sliding Window Log Lua script                               |
| `RateLimitPolicyRegistry`   | `apps/api/src/rate-limit/`                   | Resolves the policies for a route and stage                          |
| `RateLimitIdentityResolver` | `apps/api/src/rate-limit/`                   | Normalizes IPs, users, identifiers, accounts, sessions               |
| `RateLimitKeyFactory`       | `apps/api/src/rate-limit/`                   | Builds namespaced, HMAC-pseudonymized keys                           |
| `RateLimitService`          | `apps/api/src/rate-limit/`                   | Evaluates a stage and raises 429 or 503                              |
| `IpRateLimitHook`           | `apps/api/src/rate-limit/`                   | Early IP enforcement in Fastify `onRequest`                          |
| `RateLimitGuard`            | `apps/api/src/rate-limit/`                   | User enforcement after authentication                                |
| `RateLimitMetrics`          | `apps/api/src/rate-limit/`                   | Counters, latency histogram, sampled logs                            |

## Request lifecycle

```mermaid
flowchart TD
  Client[Client request] --> Cors[CORS hook]
  Cors -->|valid preflight| Preflight[204 preflight response]
  Cors --> Edge["IpRateLimitHook: global.ip + endpoint IP policy"]
  Edge -->|exhausted| R429[429]
  Edge -->|Redis down| R503[503]
  Edge --> Parse[Body parsing and routing]
  Parse --> Jwt[JwtAuthGuard]
  Jwt --> Admin[AdminGuard]
  Admin --> User["RateLimitGuard: global.user + endpoint user policy"]
  User -->|exhausted| R429
  User --> Pipe[ZodValidationPipe]
  Pipe --> Service["Domain service: identifier, account, session policies"]
  Service -->|exhausted| R429
  Service --> Handler[Business logic]
```

1. The CORS hook answers valid preflights (`OPTIONS` with `Origin` and `Access-Control-Request-Method`) without consuming quota. Any other `OPTIONS` request goes through the IP limiter and then receives the same 400 or 404 as before.
2. `IpRateLimitHook` runs before body parsing, so malformed bodies, unknown routes, and invalid tokens consume IP quota.
3. `JwtAuthGuard` and `AdminGuard` keep their existing behavior.
4. `RateLimitGuard` applies user policies using `request.user.id`, which only `JwtAuthGuard` sets.
5. Service-stage policies run after Zod validation, inside `AuthService` and `RefreshRotationService`.

## IP-based and user-based enforcement

- **IP** policies apply to every request, authenticated or not. They use Fastify's `request.ip`.
- **User** policies apply to every protected endpoint. The key is the user ID, so all sessions of a user share one quota, and token refresh does not reset it.
- An authenticated request must pass both.

## Global and endpoint policies

`@RateLimit('policy.id')` on a controller or handler adds an endpoint policy. Class and handler declarations are merged, and global policies always remain active. There is no override that removes a global policy.

`@SkipRateLimit()` is accepted only on `GET /health`, `GET /health/live`, and `GET /health/ready`. Startup fails if it appears elsewhere, if a global or service-stage policy is declared with `@RateLimit`, or if a declared route cannot be matched to a registered Fastify route.

Keys contain the policy ID and never the URL, so route parameters and query strings cannot create new buckets.

| Policy ID                      | Dimension  | Stage         |   Default |
| ------------------------------ | ---------- | ------------- | --------: |
| `global.ip`                    | IP         | edge          | 600 / 60s |
| `global.user`                  | user       | authenticated | 120 / 60s |
| `auth.login.ip`                | IP         | edge          |  30 / 60s |
| `auth.login.identifier`        | identifier | service       |   5 / 60s |
| `auth.login.account`           | account    | service       |   5 / 60s |
| `auth.register.ip`             | IP         | edge          |   5 / 60s |
| `auth.register.identifier`     | identifier | service       |   5 / 60s |
| `auth.refresh.ip`              | IP         | edge          |  30 / 60s |
| `auth.refresh.session`         | session    | service       |  15 / 60s |
| `auth.csrf.ip`                 | IP         | edge          |  60 / 60s |
| `auth.logout.user`             | user       | authenticated |  15 / 60s |
| `auth.session-revocation.user` | user       | authenticated |  10 / 60s |
| `admin.mutation.user`          | user       | authenticated |  60 / 60s |
| `profile.write.user`           | user       | authenticated |  30 / 60s |
| `profile.availability.user`    | user       | authenticated |  30 / 60s |

`admin.mutation.user` applies automatically to any non-safe method on an `@AdminOnly` route. The current admin routes are read-only, so no production route triggers it yet.

### Effective policies per auth endpoint

| Endpoint                           | Policies                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| `POST /auth/login`                 | `global.ip`, `auth.login.ip`, `auth.login.identifier`, `auth.login.account`           |
| `POST /auth/register`              | `global.ip`, `auth.register.ip`, `auth.register.identifier` (email, username, mobile) |
| `POST /auth/refresh`               | `global.ip`, `auth.refresh.ip`, `auth.refresh.session`                                |
| `GET /auth/csrf`                   | `global.ip`, `auth.csrf.ip`                                                           |
| `POST /auth/logout`                | `global.ip`, `global.user`, `auth.logout.user`                                        |
| `GET /auth/me`                     | `global.ip`, `global.user`                                                            |
| `GET /auth/sessions`               | `global.ip`, `global.user`                                                            |
| `DELETE /auth/sessions/:sessionId` | `global.ip`, `global.user`, `auth.session-revocation.user`                            |
| `DELETE /auth/sessions`            | `global.ip`, `global.user`, `auth.session-revocation.user`                            |

## Sliding Window Log

Each bucket is one Redis sorted set. Scores are Redis server timestamps in milliseconds and members are unique per request.

```mermaid
flowchart TD
  Start[EVALSHA bucket, limit, window, member] --> Time[Read Redis TIME]
  Time --> Trim["ZREMRANGEBYSCORE entries older than window"]
  Trim --> Count[ZCARD]
  Count --> Check{count >= limit?}
  Check -->|yes| Reject["Return rejected; retryAfter from oldest active entry"]
  Check -->|no| Add[ZADD unique member]
  Add --> Expire["PEXPIRE window"]
  Expire --> Allow[Return allowed and remaining]
```

- The whole decision runs atomically in one Lua script.
- Rejections do not add entries or refresh the TTL.
- `retryAfterMs` is the time until the oldest active entry leaves the window. If a limit was lowered below the current count, the entry whose expiry frees capacity is used.
- `ioredis` `defineCommand` uses `EVALSHA` and falls back to `EVAL` on `NOSCRIPT`.
- Each script touches a single key, so it is compatible with Redis Cluster.

**Complexity.** Time per decision is O(log N + M), where N is the bucket size and M is the number of expired entries removed. Memory is O(N) per bucket, bounded by the configured limit.

### Charging across policies

Buckets in the same stage are sent together in one auto-pipelined round trip. Each bucket is atomic on its own; there is no transaction across buckets. A bucket that admits a request is charged even when another bucket in the same stage, or a later stage, rejects it. The 429 reports the longest retry interval among the rejections in that stage.

## Authentication and brute force protection

```mermaid
sequenceDiagram
  participant C as Client
  participant E as IpRateLimitHook
  participant A as AuthService
  participant R as Redis
  participant D as PostgreSQL
  C->>E: POST /auth/login
  E->>R: global.ip + auth.login.ip
  E->>A: admitted
  A->>A: CSRF contract and Origin checks
  A->>R: auth.login.identifier
  A->>D: look up user
  A->>R: auth.login.account (real or synthetic)
  A->>A: Argon2id verifyOrDummy
  A-->>C: 200 or generic 401
```

- Identifiers use `classifyLoginIdentifier`, the same canonicalization as login.
- Username and email aliases share `auth.login.account`.
- Unknown identifiers consume a synthetic account bucket, so both paths perform the same steps and return identical errors.
- Buckets are shared by web and admin.
- Every attempt counts, including successful ones. Nothing is reset on success, and there is no permanent lockout.
- Registration limits each normalized email, username, and mobile before hashing.

Residual risk: someone who knows both aliases of an account could infer that they belong together by exhausting one and trying the other.

### Refresh

```mermaid
sequenceDiagram
  participant C as Client
  participant E as IpRateLimitHook
  participant S as RefreshRotationService
  participant D as PostgreSQL
  participant R as Redis
  C->>E: POST /auth/refresh
  E->>R: global.ip + auth.refresh.ip
  E->>S: rotate
  S->>D: BEGIN, lock token and session
  S->>S: verify CSRF, expiry, revocation
  S->>R: auth.refresh.session
  alt limited
    S->>D: ROLLBACK
    S-->>C: 429
  else admitted
    S->>D: reuse detection or consume and rotate
    S->>D: COMMIT
    S-->>C: 200
  end
```

The session bucket is charged once per refresh call, even if the transaction is retried. The row lock is held during one Redis call, bounded by `REDIS_COMMAND_TIMEOUT_MS`.

## Trusted proxies

`TRUSTED_PROXY_CIDRS` is a comma-separated list of proxy IPs or CIDR ranges. It is empty by default, so `X-Forwarded-For` is ignored. `X-Real-IP` is never read. Values such as `true`, `0.0.0.0/0`, and `::/0` are rejected.

When the direct peer is trusted, Fastify walks `X-Forwarded-For` from the right and uses the first untrusted address. Configure the proxy to append the client address, and list every proxy hop.

IPv4-mapped IPv6 addresses are treated as IPv4. Other IPv6 addresses are grouped by `RATE_LIMIT_IPV6_PREFIX_LENGTH` (default 64). Users behind a shared NAT share the IP quota, so size IP limits for your audience.

## HTTP 429 and Retry-After

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 42
Cache-Control: no-store

{"statusCode":429,"code":"RATE_LIMIT_EXCEEDED","message":"Too many requests. Please try again later.","retryAfter":42}
```

`Retry-After` is whole seconds rounded up and is exposed through CORS. Responses never include keys, identities, or policy names. OpenAPI documents 429 and 503 on every limited operation.

### Frontend behavior

`@devlab/auth` handles 429 for both apps:

- `apiRequest` parses `Retry-After` and never refreshes because of a 429.
- TanStack Query uses `shouldRetryQuery`, which does not retry 429.
- Login, registration, and session management show a countdown and block resubmission.
- Other rate limited calls show an app-wide banner.
- A rate limited refresh keeps the session and starts a cooldown shared across tabs.
- Bootstrap shows the shared Smart Error Modal with a manual retry.
- A rate limited logout keeps the session.
- Expired cooldowns never replay requests.

## Redis failure handling

If a decision cannot be made, the API returns `503` with `RATE_LIMIT_UNAVAILABLE`. There is no in-memory fallback.

`RATE_LIMIT_GENERAL_FAILURE_MODE=open` lets only `global.ip` and `global.user` pass during an outage. Security-critical policies always fail closed, and any stage that includes one fails closed. Fail-open events are counted and logged. The default is `closed`.

The client uses connect and command timeouts, no offline queue, no command retries, and jittered exponential reconnect backoff capped at 5 seconds.

| Route               | Meaning                                                 |
| ------------------- | ------------------------------------------------------- |
| `GET /health`       | Existing database check                                 |
| `GET /health/live`  | Process liveness                                        |
| `GET /health/ready` | PostgreSQL and Redis readiness, 503 when either is down |

## Horizontal scaling

```mermaid
flowchart LR
  Clients[Clients] --> LB[Load balancer]
  LB --> A1[API replica 1]
  LB --> A2[API replica 2]
  LB --> A3[API replica 3]
  A1 --> Redis[(Redis)]
  A2 --> Redis
  A3 --> Redis
  A1 --> PG[(PostgreSQL)]
  A2 --> PG
  A3 --> PG
```

Replicas keep no quota state and take no application locks. A request costs one Redis round trip for the edge stage, one for the user stage, and one per service-stage check. Throughput is bounded by the Redis primary. The client connects to a single endpoint; use a managed Redis endpoint or proxy for failover.

## Configuration

| Variable                                    | Default        | Notes                                                         |
| ------------------------------------------- | -------------- | ------------------------------------------------------------- |
| `REDIS_URL`                                 | required       | `redis://` or `rediss://`; credentials required in production |
| `REDIS_CONNECT_TIMEOUT_MS`                  | 2000           |                                                               |
| `REDIS_COMMAND_TIMEOUT_MS`                  | 500            |                                                               |
| `RATE_LIMIT_KEY_PREFIX`                     | `devlab`       |                                                               |
| `RATE_LIMIT_HMAC_SECRET`                    | required       | At least 32 chars, distinct from auth secrets                 |
| `RATE_LIMIT_IPV6_PREFIX_LENGTH`             | 64             | 32 to 128                                                     |
| `RATE_LIMIT_GENERAL_FAILURE_MODE`           | `closed`       | `closed` or `open`                                            |
| `RATE_LIMIT_METRICS_INTERVAL_SECONDS`       | 60             |                                                               |
| `RATE_LIMIT_REJECTION_LOG_INTERVAL_SECONDS` | 10             |                                                               |
| `TRUSTED_PROXY_CIDRS`                       | empty          |                                                               |
| `RATE_LIMIT_<POLICY>_LIMIT`                 | policy default | 1 to 100000                                                   |
| `RATE_LIMIT_<POLICY>_WINDOW_SECONDS`        | 60             | 1 to 86400                                                    |

`<POLICY>` is the upper-cased policy ID with `.` and `-` replaced by `_`, for example `RATE_LIMIT_AUTH_LOGIN_IP_LIMIT`. Unknown policy variables fail startup. In production, each policy has a maximum limit and security-critical windows must be at least 10 seconds.

Keys look like `<prefix>:<NODE_ENV>:rl:v1:<policyId>:<hmac>`.

## Observability

Structured logs use the `RateLimit` and `Redis` contexts:

- `rate_limit.rejected`: at most once per policy per interval, with a suppressed count and the Fastify request ID.
- `rate_limit.storage.error` and `rate_limit.storage.recovered`.
- `rate_limit.metrics`: periodic totals for allowed, rejected, 429s, storage errors, fail-open, availability, per-policy counts, and latency.

Labels are limited to policy IDs. Identities and secrets are not logged.

## Testing

```bash
pnpm docker:up
pnpm --filter @devlab/api test
pnpm --filter @devlab/api test:distributed
pnpm --filter @devlab/auth test
pnpm e2e
pnpm e2e:rate-limit
```

API tests use `TEST_REDIS_URL` and a unique key prefix per app. `test:distributed` starts two API processes and prints a benchmark line. `pnpm e2e:rate-limit` runs the web and admin rate limit scenarios serially with the low quotas in `tests/e2e/config/rate-limit.ts`.

## Operations

- **Persistence:** local Compose enables AOF with `everysec`. Losing Redis data resets quotas, so enable persistence or accept that window.
- **Availability:** because the default is fail closed, Redis availability bounds API availability. Use a replicated, managed Redis with automatic failover.
- **Eviction:** use `noeviction`. Evicting buckets silently resets limits. With `noeviction`, a full Redis returns errors and the API fails closed.
- **Memory:** roughly 100 to 150 bytes per stored entry. Worst case per bucket is about `limit × 150` bytes. The number of buckets follows the number of distinct active identities.
- **Network:** keep Redis on a private network. Compose binds to `127.0.0.1`. Use `rediss://` in production.
- **Scale limits:** exact logs grow with the limit, so very large quotas are costly. For quotas in the tens of thousands, a counter-based approximation would be cheaper.
- **Measured:** a local run with two API processes and 40 concurrent clients admitted exactly 50 of 400 requests against a limit of 50, at about 1,900 requests per second with p95 HTTP latency near 43 ms. A single sequential script call took about 0.7 ms at p50. These figures come from one development machine; rerun `test:distributed` on your own hardware.
