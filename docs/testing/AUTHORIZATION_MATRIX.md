# Membership authorization matrix

Demo identity (`x-demo-user-id`) is a **local educational fixture**, not production authentication.

Missing membership returns **HTTP 404** (`Project not found`) to avoid disclosing protected resources.

## Project & task API

| Endpoint | Authenticated member | Authenticated non-member | Missing/invalid identity | Nonexistent resource |
| -------- | -------------------- | ------------------------ | ------------------------ | -------------------- |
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

## Admin API (baseline limitation)

| Endpoint | Behavior |
| -------- | -------- |
| `GET /admin/stats` | Any valid demo user; **not** membership-scoped |
| `GET /admin/projects` | All projects |
| `GET /admin/tasks` | All tasks |

This is an intentional educational baseline limitation and a future production security requirement. Do not treat Admin as production-grade authorization.
