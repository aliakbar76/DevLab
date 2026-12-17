# Design review — after

Viewport captures of the running redesign. Desktop shots are 1440×900. The mobile shot is 390×844.

Setup for every file: demo user Ava Chen (`clseeduser000000000000001` in `localStorage` key `devlab.demoUserId`), locale cookie `devlab.locale`, and next-themes `localStorage` key `theme`.

| File | App | Route | Locale | Theme |
| --- | --- | --- | --- | --- |
| `web-overview-fa-light.png` | Web | `/` | fa | light |
| `web-overview-fa-dark.png` | Web | `/` | fa | dark |
| `web-overview-en-light.png` | Web | `/` | en | light |
| `web-overview-en-dark.png` | Web | `/` | en | dark |
| `web-projects-fa-light.png` | Web | `/projects` | fa | light |
| `web-projects-en-light.png` | Web | `/projects` | en | light |
| `web-settings-en-light.png` | Web | `/settings` | en | light |
| `admin-dashboard-fa-light.png` | Admin | `/` | fa | light |
| `admin-dashboard-en-light.png` | Admin | `/` | en | light |
| `admin-dashboard-en-dark.png` | Admin | `/` | en | dark |
| `admin-users-en-light.png` | Admin | `/users` | en | light |
| `web-overview-mobile-fa-light.png` | Web | `/` | fa | light |

Dashboards are populated (web overview: 10 projects, 69 active tasks; admin: 20 users, 14 projects, 120 tasks). Persian chrome is present on `fa` shots. No horizontal overflow was measured. Demo project descriptions are bilingual, so Persian sentences also appear inside cards on English screens. The mobile header wraps the theme controls and demo badge onto a second row.
