# Design review

Static captures of the web and admin UI before and after the redesign. The after set is the current reference for locale, theme, and layout.

Shot index for the after files: [after/README.md](after/README.md).

Setup for the after shots: demo user Ava Chen (`clseeduser000000000000001` in `localStorage` key `devlab.demoUserId`), cookie `devlab.locale`, and `next-themes` key `theme`. Desktop frames are 1440×900. The mobile frame is 390×844.

## Before

| Path | App |
| --- | --- |
| [before/web-overview.png](before/web-overview.png) | Web overview |
| [before/admin-dashboard.png](before/admin-dashboard.png) | Admin dashboard |

## After

| Path | App | Route | Locale | Theme |
| --- | --- | --- | --- | --- |
| [after/web-overview-fa-light.png](after/web-overview-fa-light.png) | Web | `/` | fa | light |
| [after/web-overview-fa-dark.png](after/web-overview-fa-dark.png) | Web | `/` | fa | dark |
| [after/web-overview-en-light.png](after/web-overview-en-light.png) | Web | `/` | en | light |
| [after/web-overview-en-dark.png](after/web-overview-en-dark.png) | Web | `/` | en | dark |
| [after/web-overview-mobile-fa-light.png](after/web-overview-mobile-fa-light.png) | Web | `/` | fa | light |
| [after/web-projects-fa-light.png](after/web-projects-fa-light.png) | Web | `/projects` | fa | light |
| [after/web-projects-en-light.png](after/web-projects-en-light.png) | Web | `/projects` | en | light |
| [after/web-settings-en-light.png](after/web-settings-en-light.png) | Web | `/settings` | en | light |
| [after/admin-dashboard-fa-light.png](after/admin-dashboard-fa-light.png) | Admin | `/` | fa | light |
| [after/admin-dashboard-en-light.png](after/admin-dashboard-en-light.png) | Admin | `/` | en | light |
| [after/admin-dashboard-en-dark.png](after/admin-dashboard-en-dark.png) | Admin | `/` | en | dark |
| [after/admin-users-en-light.png](after/admin-users-en-light.png) | Admin | `/users` | en | light |

Persian chrome is on the `fa` shots. Demo project and task text can still contain Persian sentences on English shots, because that copy is stored in the database. See [bilingual content](../demo-data/README.md#bilingual-content).
