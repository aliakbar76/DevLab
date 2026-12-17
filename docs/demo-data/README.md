# Demo data

DevLab has two seeds. They do not share a database.

| Command | Script | What it writes |
| --- | --- | --- |
| `pnpm db:seed` | `packages/database/prisma/seed.ts` | Baseline: 5 users, 3 projects, and their tasks. Idempotent. This is the dataset E2E expects. |
| `pnpm db:seed:demo` | `packages/database/prisma/seed-demo.ts` | Rich local demo: 20 users, 14 projects, 120 tasks, 50–60 memberships. Upserts by id. |
| `pnpm db:seed:demo:reset` | same script with `--reset` | Deletes every task, membership, project, and user on the approved demo database, then upserts the rich dataset. |

Run them from the repository root after `pnpm docker:up`, `pnpm db:generate`, and `pnpm db:migrate`.

Docker Compose publishes PostgreSQL on host port **5434** (container 5432), database `devlab`, role `devlab`. [`.env.example`](../../.env.example) uses that URL. Older notes in `docs/architecture/OVERVIEW.md` and `docs/DEVLAB_BASELINE_REPORT.md` still say host port 5433.

## Guard rules

`pnpm db:seed:demo` and `pnpm db:seed:demo:reset` refuse to run unless every check passes. The rules live in [`packages/database/prisma/seed-guard.ts`](../../packages/database/prisma/seed-guard.ts).

Static checks (no connection yet):

- `DATABASE_URL` is `postgres:` or `postgresql:`.
- Host is `localhost` or `127.0.0.1`.
- Database name is exactly `devlab`.
- Role is exactly `devlab`.
- Port matches the port in the repository `.env` (the file the seed loads first, then `packages/database/.env`).
- Port **5435** is refused. That port belongs to the E2E database.
- Database names `devlab_e2e`, `devlab_test`, or any name containing `prod` are refused.

Live checks, after those pass:

- `SELECT current_database(), current_user` must return `devlab` / `devlab`.
- The process URL must match the canonical `.env` URL, including the password.
- `--reset` is allowed only after that proof. It does not relax the checks.

`pnpm db:seed` does not use this guard. Point it only at a database you mean to fill with the small baseline.

## Identities

The first five people are the baseline seed. Their ids are stable and exported from `@devlab/contracts` as `DEMO_USER_IDS`. The default web identity is Ava Chen.

| Key | Name | Email | Id |
| --- | --- | --- | --- |
| ava | Ava Chen | ava.chen@devlab.local | `clseeduser000000000000001` |
| marcus | Marcus Reed | marcus.reed@devlab.local | `clseeduser000000000000002` |
| sofia | Sofia Alvarez | sofia.alvarez@devlab.local | `clseeduser000000000000003` |
| noah | Noah Patel | noah.patel@devlab.local | `clseeduser000000000000004` |
| elena | Elena Brooks | elena.brooks@devlab.local | `clseeduser000000000000005` |

The rich demo keeps those five and adds fifteen people with the `cldemouser` prefix: Leila Karimi, Arman Hosseini, Maya Okonkwo, Kenji Sato, Priya Nair, Jonas Keller, Fatima El-Sayed, Hugo Martins, Yara Haddad, Owen Blake, Nina Volkova, Samir Ghosh, Chloe Nguyen, Reza Ahmadi, Hannah Berg. Emails are `{name}@devlab.local` with dots and hyphens as in the dataset (for example `fatima.elsayed@devlab.local`).

Baseline projects keep `clseedproj` ids:

- Platform Foundations
- Collaboration Workspace
- Developer Experience

Extra projects use `cldemoproj`. Extra memberships use `cldemomemb`. Extra tasks use `cldemotask`. Ava belongs to at least eight projects. Onboarding Sandbox and Research Notes are empty on purpose.

There is no login. The web app stores the selected user id in `localStorage` under `devlab.demoUserId` and sends it as `x-demo-user-id`. Production boot refuses `IDENTITY_MODE=demo`.

## Demo versus E2E

| | Local demo | E2E |
| --- | --- | --- |
| Compose file | `infrastructure/docker/docker-compose.yml` | `infrastructure/docker/docker-compose.e2e.yml` |
| Host port | 5434 | 5435 |
| Database / role | `devlab` / `devlab` | `devlab_e2e` / `devlab_e2e` |
| Seed | `pnpm db:seed:demo` for the rich set, or `pnpm db:seed` for the baseline | The E2E runner applies `prisma/seed.ts` on its own database |
| Id prefixes | `clseed*` plus `cldemo*` | Baseline `clseed*` rows, plus factories that namespace extra rows |

The demo guard will not write to port 5435 or to `devlab_e2e`. Do not point `DATABASE_URL` at the E2E database to “refresh” Playwright data.

## Bilingual content

The locale cookie translates the product chrome (navigation, buttons, empty states). It does not translate rows in the database.

Stored copy is bilingual on purpose:

- A demo task description is the English sentence. When the dataset includes a Persian sentence, `taskDescription` appends it: `"English sentence Persian sentence"`.
- Some project descriptions already contain both languages in one string.
- Baseline `seed.ts` copy is English only.
- Names stay Latin in both locales.

An English UI can still show Persian sentences inside cards. A Persian UI still shows English names and the English half of those descriptions. That is the demo content, not a missing translation. Screenshot notes for this live in [design review](../design-review/README.md).
