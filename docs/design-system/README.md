# Design system

Shared visual language for the web and admin apps. Implement screens with these tokens and components instead of one-off colors, type sizes, or dialogs.

## Tokens

Source of truth: [`packages/ui/src/globals.css`](../../packages/ui/src/globals.css).

Both apps import it from their own `globals.css`:

```css
@import '@devlab/ui/globals.css';
```

Colors are HSL channels on `:root` (light) and `.dark`. Tailwind v4 maps them in the same file with `@theme inline`, so utilities such as `bg-primary`, `text-muted-foreground`, and `border-border` stay semantic.

| Group | Examples |
| --- | --- |
| Surfaces | `--background`, `--foreground`, `--card`, `--surface`, `--surface-muted` |
| Actions | `--primary`, `--secondary`, `--accent`, `--destructive` |
| Status | `--success`, `--warning`, `--info`, `--status-todo`, `--status-progress`, `--status-done` |
| Chrome | `--border`, `--input`, `--ring` |
| Radius | `--radius` and the `sm` / `md` / `lg` / `xl` / `2xl` steps |
| Elevation | `--shadow-xs` through `--shadow-xl` |
| Motion | `--duration-fast` (120ms), `--duration-normal` (180ms), `--duration-slow` (280ms), `--ease-standard`, `--ease-emphasized` |
| Stacking | `--z-sticky`, `--z-dropdown`, `--z-overlay`, `--z-modal`, `--z-toast`, `--z-tooltip` |

`prefers-reduced-motion: reduce` disables `.animate-rise`, `.animate-fade`, and the progress-bar width transition.

[`packages/ui/tailwind.preset.ts`](../../packages/ui/tailwind.preset.ts) repeats the semantic color map for Tailwind configs that still use `theme.extend`. New utilities should follow `globals.css`.

## Typography

Each Next.js app loads fonts in its own `src/lib/fonts.ts` (the web and admin files match). `next/font` has to run inside the app, so the files stay duplicated.

| Variable | Face | Use |
| --- | --- | --- |
| `--font-sans` | Geist | Latin UI (`dir="ltr"`) |
| `--font-mono` | Geist Mono | `code`, `kbd`, `pre` |
| `--font-fa` | Vazirmatn | Persian UI (`html[dir="rtl"]`) |

Scale and weight live on the type utilities in `globals.css`:

| Class | Role |
| --- | --- |
| `.type-page` | Page title |
| `.type-section` | Section heading |
| `.type-card` | Card title |
| `.type-body` | Body copy |
| `.type-label` | Labels, badges, compact controls |
| `.type-support` | Secondary metadata |
| `.type-metric` | Large numbers (tabular) |

Use logical spacing (`ps`, `pe`, `ms`, `me`, `start`, `end`) so Persian layout does not need a second stylesheet. Mirror directional icons with `rtl:rotate-180` or `rtl:-scale-x-100`.

## Components

Import from `@devlab/ui`. Props that contain words the user can read are required or passed in by the app, because this package does not own the locale.

| Export | Role |
| --- | --- |
| `Button`, `buttonVariants` | Actions. Variants: `default`, `secondary`, `outline`, `ghost`, `destructive` |
| `IconButton` | Icon-only button. `label` is the accessible name |
| `Input`, `Textarea`, `Label` | Form fields |
| `Select` and its parts | Listbox |
| `Dialog` and its parts | Modal. `DialogContent` requires `closeLabel` for the close button |
| `Card` and its parts | Grouped content |
| `Badge` | Compact status or mode chip |
| `StatusBadge` | Task status. `label` is required (translated by the app) |
| `ProgressBar` | Completion meter |
| `StatMetric` | Label plus value |
| `PageHeader` | Title, description, optional eyebrow and actions |
| `EmptyState`, `ErrorState` | Empty and failed data regions |
| `SmartErrorModal` | Shared Web/Admin decision modal for network, server, and timeout failures |
| `Avatar` | Person mark |
| `Skeleton` | Loading placeholder |
| `Separator` | Divider |
| `AppShellLayout` | Sidebar, top bar, and main column |
| `ThemeProvider` | `next-themes` wrapper |
| `ThemeSwitcher` | Light / dark / system. Pass `label` and `labels` from the catalog |
| `LanguageSwitcher` | Presentational `fa` / `en` control. The app passes `locale`, `onLocaleChange`, and `labels` |
| `cn` | `clsx` + `tailwind-merge` |

`ThemeSwitcher` still has English fallbacks (`Theme`, `Light`, `Dark`, `System`) so a forgotten prop stays usable. Web and admin always pass translated `label` and `labels`.

## Single source of truth

| Concern | Where it lives |
| --- | --- |
| Color, type, radius, shadow, motion | `packages/ui/src/globals.css` |
| Tailwind color preset | `packages/ui/tailwind.preset.ts` |
| React UI primitives | `packages/ui/src` |
| Copy and locale rules | `packages/i18n` — see [i18n](../i18n/README.md) |
| API and domain types | `packages/contracts` |
| Task status → message path | `apps/web/src/lib/status.ts` and `apps/admin/src/lib/status.ts` |

## Duplication left in the apps

These pairs match, or almost match, and were not extracted:

| Files | Why they stay put |
| --- | --- |
| `apps/*/src/lib/locale.tsx` | Locale state stays in the apps. `@devlab/i18n` stays free of React, and `@devlab/ui` does not own the provider. |
| `apps/*/src/lib/fonts.ts` | `next/font/google` must be called from each Next.js app. |
| `apps/*/src/lib/status.ts` | Message-path maps checked against `TaskStatus`. Web also exports `STATUS_OPTION_PATH`. A shared module would add a contracts dependency to `@devlab/i18n` for a few lines. |
| `apps/*/src/components/shell-sidebar.tsx` | Uses `next/link`, `usePathname`, and `useLocale`. Pulling it into `@devlab/ui` would make the UI package depend on Next.js. |

Each file starts with a comment that names its twin. The language switcher used to be one of these pairs. It is now the presentational `LanguageSwitcher` in `@devlab/ui`.
