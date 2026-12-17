# Episode: Refresh tokens and sessions

**Prerequisite branch:** `episodes/authentication`

## Learning goal

Add persistent authentication sessions with opaque HttpOnly refresh tokens, CSRF protection, session-bound access JWTs, automatic frontend renewal, and user-facing session revocation—without rewriting Phase 1 password/JWT foundations.

## Architecture summary

| Credential | Lifetime | Storage | Transport |
|------------|----------|---------|-----------|
| Access JWT | 15 minutes (default) | Frontend memory only | `Authorization: Bearer` |
| Refresh token | 7 days absolute (default) | HttpOnly cookie `devlab_refresh` | Cookie on `/auth/*` only |
| CSRF token | Rotated on bootstrap/refresh | Frontend memory | `X-CSRF-Token` header |

Refresh tokens are HMAC-SHA-256 digested with `REFRESH_TOKEN_PEPPER` (never equal to `JWT_SECRET`) before PostgreSQL storage.

Access JWTs include a required `sid` claim. The API guard loads `AuthSession` on every protected request (indexed PK lookup; no revocation cache). Legacy tokens without `sid` are rejected.

### Cookie sharing

Web (`:3000` / E2E `:3110`) and Admin (`:3001` / E2E `:3111`) call the same API host. The refresh cookie is scoped to the **API host**, so both apps share one browser cookie jar entry for that host. Login with an existing cookie revokes that session first, then creates a new one.

Cross-origin SPA → API requires `SameSite=None` with `Secure=true` (Chromium rejects `SameSite=None` without Secure; `http://localhost` still accepts Secure cookies).

### CSRF strategy

1. Origin allowlist (`CORS_ORIGINS`) with Referer fallback  
2. Session-bound CSRF secret (hash in `AuthSession`)  
3. `X-CSRF-Token` header  
4. SameSite cookie as defense-in-depth  
5. Login requires trusted Origin + `Content-Type: application/json`

## Key flows

```mermaid
sequenceDiagram
  participant Browser
  participant API
  participant DB
  Browser->>API: POST /auth/login Origin JSON
  API->>DB: create AuthSession hash only
  API-->>Browser: accessToken csrfToken Set-Cookie refresh
  Browser->>API: GET /projects Bearer
  API->>DB: assert AuthSession by sid
  API-->>Browser: 200
```

```mermaid
sequenceDiagram
  participant Browser
  participant Auth as DevLabAuth
  participant API
  Browser->>Auth: reload
  Auth->>API: GET /auth/csrf credentials
  API-->>Auth: csrfToken
  Auth->>API: POST /auth/refresh X-CSRF-Token cookie
  API-->>Auth: accessToken user
  Auth->>Auth: memory token authenticated
```

```mermaid
sequenceDiagram
  participant R1 as Request1
  participant R2 as RequestN
  participant Coord as SingleFlight
  participant API
  R1->>Coord: 401 expired
  R2->>Coord: 401 expired
  Coord->>API: one POST /auth/refresh
  API-->>Coord: new accessToken
  Coord-->>R1: retry once
  Coord-->>R2: retry once
```

## Endpoints

| Method | Path | Notes |
|--------|------|-------|
| POST | `/auth/login` | Sets refresh cookie; returns access + csrf |
| POST | `/auth/refresh` | Cookie + CSRF; does not extend absolute expiry |
| GET | `/auth/csrf` | Bootstrap; `Cache-Control: no-store` |
| POST | `/auth/logout` | Revokes current session; clears cookie |
| GET | `/auth/sessions` | List own sessions |
| DELETE | `/auth/sessions/:id` | Revoke one |
| DELETE | `/auth/sessions` | Revoke all |

## Environment

See `.env.example`: `REFRESH_TOKEN_PEPPER`, `AUTH_SESSION_TTL_SECONDS`, `CORS_ORIGINS`, `AUTH_COOKIE_SECURE`, refresh rate limits.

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

- Possession of a copied refresh cookie **plus** a valid CSRF token can refresh until the session is revoked (CSRF reduces, does not eliminate, cookie theft impact).
- Session validation is a DB round-trip per protected request (correctness over cache).
- Expired session rows are pruned opportunistically, not by a background worker.
- No refresh-token rotation / reuse detection (intentionally out of scope).
- In-memory rate limits are per process.
