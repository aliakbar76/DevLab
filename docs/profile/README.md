# User profile

Authenticated users complete and edit a single profile at `/profile` in the web app.

## Identity conflicts resolved against the baseline

- **Email** is the account login identity. There is no verified email-change workflow, so the profile page shows email read-only and write payloads that include `email` are rejected.
- **Account mobile** (`User.mobile`) remains the unique international sign-in identifier. Seed and E2E users keep their UK `+44…` numbers. The profile stores a separate required Iranian contact mobile, unique across profiles. Format checks do not prove ownership.
- **Name**: registration still allows `User.name` of 1–120 characters. Saving a profile writes `fullName` (2–100) to `User.name` so display name stays single-sourced.
- **Jalali**: `@devlab/i18n` `formatDate` already displays the Persian calendar. There is no Jalali input widget, so the form accepts Gregorian `YYYY-MM-DD` (Persian/Arabic digits allowed).
- **HTTP**: CORS allows `POST` and `PATCH`, not `PUT`. Completion uses `POST /profile`; edits use `PATCH /profile`.

## Field policies

Shared rules live in `@devlab/contracts` (`profile-policy.ts`, `profile-normalize.ts`, `profile.ts`).

| Field | Rule |
| --- | --- |
| `fullName` | Required, trim, 2–100, Unicode letters plus spaces and `.'’-` |
| `email` | Read-only account email |
| `mobile` | Required Iranian mobile; `09…`, `+989…`, `00989…`; stored as `+989…` |
| `nationalId` | Required 10-digit string; leading zeros kept; checksum + repeated-digit rejection; structure only |
| `birthDate` | Real `YYYY-MM-DD`; not future; age 18–100 in `Asia/Tehran`; PostgreSQL `DATE` |
| `workExperience` | Integer 0–80; empty string is not coerced to 0; cannot exceed age − 15 |
| `address` | Optional; empty becomes `null`; otherwise 10–500 |
| `website` | Optional absolute `http`/`https` URL, max 2048, no credentials |
| `employmentType` | `employed`, `selfEmployed`, `freelancer`, `unemployed`, `student` |
| `companyName` | Required for employed/selfEmployed; optional for freelancer; forbidden for unemployed/student |
| `skills` | 1–20 trimmed labels, 1–50 chars; case-insensitive dedupe keeps the first label |
| `biography` | Optional, max 2000, interior line breaks preserved |
| `profileImage` | Optional JPEG/PNG/WebP, 5 MiB, 4096×4096; server decodes and re-encodes |
| `resume` | Optional PDF, 10 MiB; parser rejects encrypted, JS, launch, and embedded files |
| `termsAcceptance` | Boolean `true` required to complete; `"false"` is not coerced; server stores `termsAcceptedAt` and `termsVersion` |

PATCH merges omitted fields with the stored profile and revalidates the result. Explicit `null` or empty optional strings clear optional fields.

Unknown and protected fields (`userId`, `email`, storage keys, terms metadata) are rejected.

## API

All routes require a Bearer access token and derive ownership from the session.

| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/profile` | Account identity plus profile or `null` |
| `POST` | `/profile` | Complete profile; JSON or multipart |
| `PATCH` | `/profile` | Partial update after merge |
| `GET` | `/profile/availability` | Advisory uniqueness after local format validation |
| `GET` | `/profile/files/image` | Owner-only image bytes |
| `GET` | `/profile/files/resume` | Owner-only PDF as attachment |

Validation errors use `statusCode`, `code`, `message`, and `fieldErrors[{ path, code, message }]`. Unique conflicts map to `nationalId` or `mobile`. Oversized uploads return **413** `PAYLOAD_TOO_LARGE`. Unsupported write `Content-Type` values return **415**. Invalid file type or image dimensions stay **400** `UPLOAD_REJECTED`.

## File storage

Set `PROFILE_STORAGE_DIR` (default `.data/profile-uploads` relative to the API process). Files use generated keys, stay private, and are served only after an ownership check. Replaced files are deleted only after a successful database write. Failed saves delete staged uploads.

## Remaining limitations

- No email or mobile verification / change workflow.
- Profile mobile format validation is not ownership proof.
- Availability checks are advisory.
- National ID validation is structural only.
- Jalali dates are display-only.
- Stored file metadata includes generated keys, MIME type, size, and image dimensions. Checksums are computed in storage helpers and are not persisted as columns.
- Resume inspection uses `pdfjs-dist` 6, which requires Node `>=22.13`. If the inspector cannot load, resume uploads fail closed.
- Playwright covers the main complete/edit/company-clear flows and API auth/persist/bypass. Image/PDF browser uploads and mobile viewport checks are covered at the API layer.
