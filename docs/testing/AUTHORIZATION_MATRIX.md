# Membership authorization matrix

Authentication uses JWT bearer access tokens. The retired `x-demo-user-id` header cannot authenticate a caller.

Missing membership returns **HTTP 404** (`Project not found`) to avoid disclosing protected resources.

## Project & task API

| Endpoint | Authenticated member | Authenticated non-member | Missing/invalid token | Nonexistent resource |
| -------- | -------------------- | ------------------------ | --------------------- | -------------------- |
| `GET /projects` | Own memberships only | — | 401 | — |
| `GET /projects/:id` | 200 | 404 | 401 | 404 |
| `POST /projects` | 201 + membership | — | 401 | — |
| `PATCH /projects/:id` | 200 | 404 (no mutation) | 401 | 404 |
| `DELETE /projects/:id` | 200 | 404 (no mutation) | 401 | 404 |
| `GET /projects/:id/members` | 200 | 404 | 401 | 404 |
| `GET /projects/:id/tasks` | 200 | 404 | 401 | 404 |
| `POST /projects/:id/tasks` | 201 | 404 (no mutation) | 401 | 404 |
| `GET /tasks/:id` | 200 if member of task project | 404 | 401 | 404 |
| `PATCH /tasks/:id` | 200 | 404 (no mutation) | 401 | 404 |
| `DELETE /tasks/:id` | 200 | 404 (no mutation) | 401 | 404 |

## Auth API

| Endpoint | Behavior |
| -------- | -------- |
| `POST /auth/login` | Public; trusted Origin + JSON; rate limited; sets HttpOnly refresh cookie |
| `POST /auth/register` | Public; trusted Origin + JSON; rate limited; creates non-admin user with no memberships |
| `POST /auth/refresh` | App cookie + generation CSRF + trusted Origin; rotates refresh token |
| `GET /auth/csrf` | Trusted Origin; read-only CSRF bootstrap; `Cache-Control: no-store` |
| `POST /auth/logout` | Bearer + CSRF; revokes current session |
| `GET /auth/sessions` | Bearer; list own sessions only |
| `DELETE /auth/sessions/:id` | Bearer + CSRF; revoke own session only |
| `DELETE /auth/sessions` | Bearer + CSRF; revoke all own sessions |
| `GET /auth/me` | Requires valid session-bound access token |

## Admin API

| Endpoint | Behavior |
| -------- | -------- |
| `GET /admin/*` | Requires authenticated **admin** (`isAdmin=true`); otherwise 403 |
| `GET /users` | Admin only |

Public registration never grants `isAdmin`.
