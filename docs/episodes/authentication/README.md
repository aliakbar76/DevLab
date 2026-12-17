# Episode: Authentication

## Learning goal

Replace the educational `x-demo-user-id` fixture with username/email + password authentication, short-lived JWT access tokens, public Web registration, and admin-gated privileged endpoints.

## What changed

- `User` now has username, normalized identity fields, optional mobile, Argon2id `passwordHash`, and `isAdmin`
- `POST /auth/login`, `POST /auth/register`, `GET /auth/me`
- Global JWT guard; health/login/register are public
- Admin API and Admin UI require `isAdmin=true` (seed Ava only)
- Web and Admin share `@devlab/auth` (Zustand in-memory token, login form, AuthGate)
- Web adds `/register` and redirects to `/login` after success
- Newly registered users have no project memberships and are never admins

## Known limitations (intentional for this episode)

- Phase 1 alone: access tokens remain valid until `exp` after client logout
- Phase 1 alone: reload requires a new login
- See `docs/episodes/refresh-token/README.md` for session-bound tokens and refresh cookies
- No email/mobile verification, OTP, SMS, or password reset

## Verify

```bash
pnpm docker:up
pnpm db:migrate:deploy
pnpm db:seed
pnpm dev
```

Seed password comes from `DEV_SEED_PASSWORD` (development/test only).
Admin login: `ava.chen` / that password.
Web login: any seeded user.
