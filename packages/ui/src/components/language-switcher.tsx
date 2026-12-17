'use client';

import { cn } from '../lib/utils';

const LOCALES = ['fa', 'en'] as const;

export type LanguageSwitcherLocale = (typeof LOCALES)[number];

const SHORT_LABEL: Record<LanguageSwitcherLocale, string> = {
  fa: 'FA',
  en: 'EN',
};

export type LanguageSwitcherProps = {
  locale: LanguageSwitcherLocale;
  onLocaleChange: (locale: LanguageSwitcherLocale) => void;
  labels: {
    group: string;
    fa: string;
    en: string;
  };
  compact?: boolean;
};

export function LanguageSwitcher({
  locale,
  onLocaleChange,
  labels,
  compact = false,
}: LanguageSwitcherProps) {
  return (
    <div
      role="radiogroup"
      aria-label={labels.group}
      className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-surface-muted p-0.5"
    >
      {LOCALES.map((value) => {
        const checked = locale === value;
        const fullLabel = labels[value];
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={fullLabel}
            onClick={() => onLocaleChange(value)}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center justify-center rounded-md px-2.5 text-xs font-semibold',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              checked ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {compact ? SHORT_LABEL[value] : fullLabel}
          </button>
        );
      })}
    </div>
  );
}
