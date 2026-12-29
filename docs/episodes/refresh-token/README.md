# Episode: Refresh tokens, rotation, and reuse detection

**Prerequisite branch:** `episodes/authentication`

## Learning goal

Keep the existing password/JWT foundations, then make refresh tokens single-use. Each login creates a token family. Every successful refresh consumes the presented token, stores only the successor digest, and detects replay of any historical token by revoking the family.

## Architecture summary

| Credential | Lifetime | Storage | Transport |
|------------|----------|---------|-----------|
| Access JWT | 15 minutes (default) | Frontend memory only | `Authorization: Bearer` |
| Refresh token | 7 days absolute (default) | HttpOnly app cookie | Cookie on `/auth/*` only |
| CSRF proof | Bound to session + generation | Frontend memory | `X-CSRF-Token` header |

Refresh tokens are HMAC-SHA-256 digested with `REFRESH_TOKEN_PEPPER`. CSRF proofs are HMAC-signed with `CSRF_SECRET`. Access JWTs use `JWT_SECRET`. The three secrets must be distinct.

Access JWTs include a required `sid` claim. The API guard loads `AuthSession` on every protected request. A revoked session rejects unexpired access tokens.

`AuthSession` is the token family owner. There is no extra family table.

```text
Session A / Family A
    RT1 → RT2 → RT3 → RT4
```

RT1–RT3 are consumed. RT4 is the only usable refresh token. Consumed rows stay until the session expires so reuse of any historical token remains detectable.

### Cookie isolation

Web and Admin call the same API host. Browsers do **not** isolate cookies by port, so a single cookie name would be shared by `localhost:3000` and `localhost:3001`.

| App | Cookie | Session `clientApp` |
|-----|--------|---------------------|
| Web | `devlab_web_refresh` | `WEB` |
| Admin | `devlab_admin_refresh` | `ADMIN` |

The API selects the cookie from the exact trusted Origin (`WEB_ORIGINS` / `ADMIN_ORIGINS`). Logout on one app clears only that app's cookie.

Cookies are HttpOnly, host-only, `Path=/auth`, `SameSite=Lax`, and `Secure` by default. This topology is same-site: SPA and API share `localhost` or a later registrable domain. A fully cross-site API host would need `SameSite=None; Secure` and is outside the current deploy assumption.

### CSRF strategy

1. Exact Origin allowlist (`WEB_ORIGINS` ∪ `ADMIN_ORIGINS`) with Referer fallback
2. HMAC CSRF proof bound to `sessionId + clientApp + refreshGeneration`
3. `X-CSRF-Token` header
4. `SameSite=Lax` as defense-in-depth
5. Login and register require trusted Origin + `Content-Type: application/json`

`GET /auth/csrf` is read-only: it never rotates refresh tokens and never writes the session. Refresh verifies CSRF against the **presented token generation**, so a replayed historical token with its matching CSRF proof still reaches reuse detection. Invalid CSRF never rotates or revokes.

## Key flows

### Successful login

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant DB
  Browser->>API: POST /auth/login Origin JSON
  API->>DB: create AuthSession family plus RT1 digest
  API-->>Browser: accessToken csrfToken Set-Cookie RT1
```

### Successful refresh-token rotation

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant DB
  Browser->>API: POST /auth/refresh RT1 CSRF-gen1
  API->>DB: lock consume RT1 insert RT2 commit
  API-->>Browser: new accessToken CSRF-gen2 Set-Cookie RT2
```

### Refresh-token reuse detection

```mermaid
sequenceDiagram
  participant Client
  participant API
  participant DB
  Client->>API: POST /auth/refresh RT1 after RT1 was consumed
  API->>DB: detect consumed token revoke family TOKEN_REUSE commit
  API-->>Client: 401 REFRESH_TOKEN_REUSE_DETECTED
```

### Concurrent refresh requests

```mermaid
sequenceDiagram
  participant R1 as Request1
  participant R2 as Request2
  participant API
  participant DB
  R1->>API: refresh RT1
  R2->>API: refresh RT1
  API->>DB: FOR UPDATE serialize
  DB-->>API: one consume succeeds
  API-->>R1: 200 successor RT2
  API->>DB: second sees consumed revoke family
  API-->>R2: 401 REFRESH_TOKEN_REUSE_DETECTED
```

### Frontend single-flight

```mermaid
sequenceDiagram
  participant R1 as Request1
  participant R2 as RequestN
  participant Coord as SingleFlight
  participant API
  R1->>Coord: 401 ACCESS_TOKEN_EXPIRED
  R2->>Coord: 401 ACCESS_TOKEN_EXPIRED
  Coord->>API: one POST /auth/refresh
  API-->>Coord: new accessToken
  Coord-->>R1: retry once
  Coord-->>R2: retry once
```

### Multi-tab refresh coordination

```mermaid
sequenceDiagram
  participant TabA
  participant TabB
  participant Lock as WebLock
  participant API
  TabA->>Lock: acquire devlab-auth-refresh
  TabB->>Lock: wait
  TabA->>API: GET /auth/csrf then POST /auth/refresh
  API-->>TabA: rotated cookie
  TabA->>Lock: release
  TabB->>Lock: acquire
  TabB->>API: GET /auth/csrf then POST /auth/refresh
  API-->>TabB: next successor
```

Web Locks and BroadcastChannel are origin-scoped. After cookie isolation, web and admin no longer share a refresh cookie, so cross-port lock sharing is unnecessary. BroadcastChannel carries logout/invalidation notices only, never tokens.

### Session revocation

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant DB
  Browser->>API: POST /auth/logout Bearer CSRF
  API->>DB: revoke session and family tokens
  API-->>Browser: 204 clear app cookie
  Browser->>API: GET /auth/me old access JWT
  API->>DB: session revoked
  API-->>Browser: 401 SESSION_REVOKED
```

## Endpoints

| Method | Path | Notes |
|--------|------|-------|
| POST | `/auth/login` | Sets the app refresh cookie; returns access + CSRF |
| POST | `/auth/refresh` | Cookie + CSRF; rotates token; absolute expiry unchanged |
| GET | `/auth/csrf` | Read-only bootstrap; `Cache-Control: no-store` |
| POST | `/auth/logout` | Bearer + CSRF; revokes current session |
| GET | `/auth/sessions` | List own sessions |
| DELETE | `/auth/sessions/:id` | Revoke one owned session |
| DELETE | `/auth/sessions` | Revoke all own sessions |

## Environment

See `.env.example`:

- `JWT_SECRET`, `REFRESH_TOKEN_PEPPER`, `CSRF_SECRET` (all ≥32 chars, all distinct)
- `AUTH_SESSION_TTL_SECONDS`
- `WEB_ORIGINS`, `ADMIN_ORIGINS`, `CORS_ORIGINS`
- `AUTH_COOKIE_SECURE`
- refresh rate limits

## Migration behavior

The rotation migration deletes existing `AuthSession` rows. Legacy sessions stored one hash and had no lineage, so they are not treated as rotation-compatible. Users sign in again once. Accounts, passwords, memberships, projects, and tasks are preserved.

## Verify

```bash
pnpm docker:up
pnpm db:migrate:deploy
pnpm db:seed
pnpm test
pnpm e2e:api
pnpm e2e:web
pnpm build
```

## Known limitations

- Rotation does **not** stop the first use of a stolen, still-active refresh token. It detects later reuse and limits the attack window.
- Concurrent presentation of the same active token is treated as reuse and revokes the family. The frontend coordinator exists to keep legitimate tabs from doing that.
- If Web Locks are unavailable, only same-tab single-flight runs. Backend reuse detection remains the safety net and may sign the user out under multi-tab races.
- Session validation is a DB round-trip per protected request.
- Expired session rows are pruned opportunistically, not by a background worker.
- Rate limits are shared across API instances through Redis. See [RATE_LIMITING.md](../../architecture/RATE_LIMITING.md).
- Cross-site API hosting is not the supported cookie topology.
