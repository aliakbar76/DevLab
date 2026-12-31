# Error handling

DevLab uses one error envelope, one client transport, and a presentation policy so Web and Admin do not show raw server text.

## Adding an API or code

1. Add a stable code in `packages/contracts` (`API_ERROR_CODES`, or the existing Auth/Profile/Rate Limit maps).
2. Throw an `HttpException` whose body already contains `statusCode`, `code`, and a public `message`. Domain helpers live in `apps/api/src/errors/domain-errors.ts`.
3. Map the code to an i18n path in `packages/auth/src/error-messages.ts` and add `en`/`fa` copy.
4. Document the envelope in OpenAPI through the shared response decorators in `apps/api/src/openapi/api-responses.ts` (`ApiErrorEnvelope`).

Successful responses are unchanged. Canonical `fieldErrors` stay an array of `{ path, code, message, params? }`. The client also accepts the older `Record<string, string[]>` shape.

## Envelope

```json
{
  "statusCode": 404,
  "code": "PROJECT_NOT_FOUND",
  "message": "Project not found",
  "requestId": "..."
}
```

Every error response includes `X-Request-Id`. Incoming IDs are accepted only when they match `REQUEST_ID_PATTERN`.

## Code → UI → retry

| Kind | UI owner | Automatic retry |
| --- | --- | --- |
| Field validation | Field + first invalid focus | No |
| Form error without a field | Form-level message | No |
| Initial query load | `ErrorState` (404 vs load/403/network) | Queries only: network/timeout and 500/502/503/504, max 2 retries |
| Background refetch with cached data | Keep data + non-blocking message | Same query policy |
| Simple mutation | Local message or toast | No |
| Decision-needed failure | Shared Smart Error Modal. Network, server, timeout, or rate-limit-unavailable copy is chosen from the error. Explicit offline text appears only when `navigator.onLine` is false. | Retry only when the caller marks it safe. Writes stay non-retryable. Unavailable retries wait for the cooldown. |
| Bootstrap recovery (refresh/CSRF temporary failure) | Same Smart Error Modal, including countdown for 429 and rate-limit unavailable | Manual retry after the cooldown |
| 429 | Existing rate-limit banner or form notice | No |
| Offline | Shared banner | No mutation replay |
| Render crash | App Router `error.tsx` / `global-error.tsx` | Manual reset + query invalidation |

`meta.errorOwner` is `local`, `page`, `toast`, `modal`, or `silent` so a page handler and the global presenter do not both notify.

## Operational exceptions

These keep their existing contracts:

- `GET /health`, `/health/live`, `/health/ready` (`{ status }` or `{ status, checks }`; dependency failure is **503**, not 500)
- Malformed CORS preflight: `text/plain` 400
- Successful file downloads remain streams

Membership misses stay **404**, now with `PROJECT_NOT_FOUND` or `TASK_NOT_FOUND`.

Transport mapping:

- Malformed JSON is **400** `MALFORMED_REQUEST`
- Request bodies or profile files over the size limit are **413** `PAYLOAD_TOO_LARGE`
- Unsupported `Content-Type` is **415** `UNSUPPORTED_MEDIA_TYPE`
- Invalid profile file type or image dimensions stay **400** `UPLOAD_REJECTED`
- Login, register, refresh, and CSRF keep **401** for Origin/CSRF failures

## Limits

- Aborting a browser request does not cancel work already accepted by the API.
- Writes are not replayed after timeout, offline, or reconnect unless a real idempotency key exists. Mutations do not auto-retry.
- Bootstrap and refresh treat network, timeout, and 5xx as temporary. They do not log the user out. An ambiguous refresh rotation still sets `blockAutoRefresh`.
- Unknown database errors become a public `INTERNAL_ERROR`. Prisma uniqueness is mapped only when the service already knows the conflict.
