import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { AuthBootstrap } from '@devlab/auth';
import { ThemeProvider } from '@devlab/ui';
import {
  DEFAULT_LOCALE,
  getMessages,
  isLocale,
  LOCALE_COOKIE,
  localeDirection,
  localeHtmlLang,
  translate,
  type Locale,
} from '@devlab/i18n';
import { fontVariables } from '@/lib/fonts';
import { LocaleProvider } from '@/lib/locale';
import { QueryProvider } from '@/lib/query-provider';
import './globals.css';

async function readLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCALE_COOKIE)?.value;
  return isLocale(raw) ? raw : DEFAULT_LOCALE;
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await readLocale();
  const messages = getMessages(locale);
  return {
    title: translate(messages, 'common.appName'),
    description: translate(messages, 'dashboard.heroDescription'),
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await readLocale();

  return (
    <html
      lang={localeHtmlLang(locale)}
      dir={localeDirection(locale)}
      suppressHydrationWarning
      className={fontVariables}
    >
      <body className={fontVariables}>
        <LocaleProvider initialLocale={locale}>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
            <QueryProvider>
              <AuthBootstrap>{children}</AuthBootstrap>
            </QueryProvider>
          </ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
