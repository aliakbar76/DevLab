export const LOCALES = ['fa', 'en'] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'fa';

export const LOCALE_COOKIE = 'devlab.locale';

export type TextDirection = 'rtl' | 'ltr';

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function localeDirection(locale: Locale): TextDirection {
  return locale === 'fa' ? 'rtl' : 'ltr';
}

/** Document `lang` attribute value (requirements use `fa` / `en`). */
export function localeHtmlLang(locale: Locale): 'fa' | 'en' {
  return locale === 'fa' ? 'fa' : 'en';
}

/** BCP 47 tag for Intl number/date formatting. */
export function localeIntlTag(locale: Locale): 'fa-IR' | 'en-US' {
  return locale === 'fa' ? 'fa-IR' : 'en-US';
}
