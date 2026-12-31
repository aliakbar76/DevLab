import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  getMessages,
  isLocale,
  translate,
} from '@devlab/i18n';

export default async function NotFound() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const messages = getMessages(locale);

  return (
    <main className="mx-auto flex min-h-[50vh] w-full max-w-lg flex-col justify-center gap-3 px-4">
      <h1 className="text-2xl font-semibold">{translate(messages, 'errors.pageNotFound')}</h1>
      <p className="text-muted-foreground">{translate(messages, 'errors.pageNotFoundHint')}</p>
      <Link href="/" className="text-sm font-semibold text-primary hover:underline">
        {translate(messages, 'errors.goHome')}
      </Link>
    </main>
  );
}
