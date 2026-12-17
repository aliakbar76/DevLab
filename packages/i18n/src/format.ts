import type { Locale } from './config';

const DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
};

const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  ...DATE_OPTIONS,
  hour: '2-digit',
  minute: '2-digit',
};

function intlLocale(locale: Locale): string {
  return locale === 'fa' ? 'fa-IR' : 'en-US';
}

function numbering(locale: Locale): Intl.NumberFormatOptions {
  return locale === 'fa' ? { numberingSystem: 'arabext' } : {};
}

function toValidDate(value: Date | string | number): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a percentage in the range 0–100.
 * `75` becomes `75%` in English and the Persian-digit equivalent in `fa`.
 */
export function formatPercent(value: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    ...numbering(locale),
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(value / 100);
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(intlLocale(locale), numbering(locale)).format(value);
}

function formatDateValue(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions,
): string {
  const date = toValidDate(value);
  if (!date) {
    return '';
  }

  const tag = intlLocale(locale);
  const base: Intl.DateTimeFormatOptions = {
    ...options,
    ...(locale === 'fa' ? { numberingSystem: 'arabext' } : {}),
  };

  if (locale !== 'fa') {
    return new Intl.DateTimeFormat(tag, base).format(date);
  }

  try {
    const formatter = new Intl.DateTimeFormat(tag, { ...base, calendar: 'persian' });
    return formatter.format(date);
  } catch {
    return new Intl.DateTimeFormat(tag, base).format(date);
  }
}

export function formatDate(value: Date | string | number, locale: Locale): string {
  return formatDateValue(value, locale, DATE_OPTIONS);
}

export function formatDateTime(value: Date | string | number, locale: Locale): string {
  return formatDateValue(value, locale, DATE_TIME_OPTIONS);
}
