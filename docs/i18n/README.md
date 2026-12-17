# Internationalization

Persian (`fa`) and English (`en`) share one message catalog. The default locale is Persian.

Package: [`packages/i18n`](../../packages/i18n). Apps read it with `useLocale()` from `src/lib/locale.tsx` (web and admin each have a copy; see the [design system](../design-system/README.md)).

## Cookie locale

| | |
| --- | --- |
| Cookie name | `devlab.locale` (`LOCALE_COOKIE`) |
| Values | `fa` or `en` |
| Default | `fa` when the cookie is missing or invalid |
| Lifetime | One year, `Path=/`, `SameSite=Lax` |

The root layout in each app reads the cookie on the server and sets `<html lang>` and `<html dir>` before paint. `lang` is `fa` or `en`. `dir` is `rtl` for Persian and `ltr` for English.

`setLocale` writes the cookie and updates `document.documentElement` immediately, so the switch does not wait for a reload. The document title and description come from `generateMetadata()`, which reads the same cookie.

## Adding a translation

1. Add the English string in [`packages/i18n/src/messages/en.ts`](../../packages/i18n/src/messages/en.ts). That object is the `Messages` type.
2. Add the same key in [`packages/i18n/src/messages/fa.ts`](../../packages/i18n/src/messages/fa.ts). The file is `satisfies Messages`, so a missing or extra key fails `pnpm typecheck`.
3. Render it with `t('section.key')`. The path type is `MessagePath`, so a typo fails typecheck.
4. Placeholders use `{name}` and are filled by the second argument: `t('dashboard.actingAs', { name })`.

Do not put user-facing sentences in components. Pass labels into `@devlab/ui` (`ThemeSwitcher`, `LanguageSwitcher`, `DialogContent`, `StatusBadge`, `IconButton`).

`settings.themeLight`, `settings.themeDark`, and `settings.themeSystem` are the stable `next-themes` values (`light`, `dark`, `system`). Visible text is the `*Label` keys.

## RTL

`localeDirection('fa')` is `rtl`. Layout uses logical CSS (`ps` / `pe`, `text-start`, `border-e`) and `rtl:` variants for icons that point in a direction.

Vazirmatn is applied when `html[dir="rtl"]` is set. Geist stays on LTR pages. See [Typography](../design-system/README.md#typography).

## Formatters

From `@devlab/i18n`:

| Function | Behavior |
| --- | --- |
| `formatNumber(value, locale)` | `en-US`, or `fa-IR` with `arabext` digits |
| `formatPercent(value, locale)` | `value` is already 0–100. `75` becomes `75%` in English and the Persian-digit equivalent in `fa` |
| `formatDate(value, locale)` | Short month, day, year. Persian uses the Persian calendar when `Intl` supports it |
| `formatDateTime(value, locale)` | Same, plus hour and minute |

Invalid dates format as an empty string.

## Playwright English cookie

The product default is Persian. English browser tests opt in before navigation with [`tests/e2e/helpers/locale.ts`](../../tests/e2e/helpers/locale.ts):

```ts
await context.addCookies([
  {
    name: 'devlab.locale',
    value: 'en',
    url: new URL(baseURL).origin,
  },
]);
```

`newEnglishContext(browser, baseURL)` does that. The cookie name in tests is `LOCALE_COOKIE` in [`tests/e2e/config/constants.ts`](../../tests/e2e/config/constants.ts) and must stay equal to `@devlab/i18n`.

Persian coverage omits the cookie, or sets `devlab.locale=fa`, and asserts `dir="rtl"`.
