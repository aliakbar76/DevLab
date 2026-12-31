'use client';

import { DEFAULT_LOCALE, getMessages, isLocale, LOCALE_COOKIE, translate } from '@devlab/i18n';

function readLocale() {
  if (typeof document === 'undefined') return DEFAULT_LOCALE;
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`));
  const raw = match?.[1] ? decodeURIComponent(match[1]) : '';
  return isLocale(raw) ? raw : DEFAULT_LOCALE;
}

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const locale = readLocale();
  const messages = getMessages(locale);

  return (
    <html lang={locale}>
      <body>
        <main style={{ padding: 24, fontFamily: 'sans-serif' }}>
          <h1>{translate(messages, 'errors.boundaryTitle')}</h1>
          <p>{translate(messages, 'errors.generic')}</p>
          <button type="button" onClick={() => reset()}>
            {translate(messages, 'errors.boundaryRetry')}
          </button>
        </main>
      </body>
    </html>
  );
}
