'use client';

// Twin of apps/admin/src/lib/locale.tsx. Kept in each app so @devlab/i18n stays React-free.

import * as React from 'react';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  getMessages,
  isLocale,
  localeDirection,
  localeHtmlLang,
  translate,
  type Locale,
  type MessagePath,
  type Messages,
} from '@devlab/i18n';

type LocaleContextValue = {
  locale: Locale;
  messages: Messages;
  t: (path: MessagePath, vars?: Record<string, string | number>) => string;
  setLocale: (locale: Locale) => void;
};

const LocaleContext = React.createContext<LocaleContextValue | null>(null);

function persistLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
  document.documentElement.lang = localeHtmlLang(locale);
  document.documentElement.dir = localeDirection(locale);
}

export function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = React.useState<Locale>(
    isLocale(initialLocale) ? initialLocale : DEFAULT_LOCALE,
  );

  const setLocale = React.useCallback((next: Locale) => {
    setLocaleState(next);
    persistLocale(next);
  }, []);

  const messages = React.useMemo(() => getMessages(locale), [locale]);
  const t = React.useCallback(
    (path: MessagePath, vars?: Record<string, string | number>) => translate(messages, path, vars),
    [messages],
  );

  const value = React.useMemo(
    () => ({ locale, messages, t, setLocale }),
    [locale, messages, t, setLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const value = React.useContext(LocaleContext);
  if (!value) {
    throw new Error('useLocale must be used within LocaleProvider');
  }
  return value;
}
