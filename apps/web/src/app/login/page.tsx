'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { LoginForm, resolveSafeNextPath, useAuthStore } from '@devlab/auth';
import { LanguageSwitcher, PageLoader, ThemeSwitcher } from '@devlab/ui';
import { useLocale } from '@/lib/locale';

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, setLocale, t } = useLocale();
  const status = useAuthStore((state) => state.status);
  const nextPath = resolveSafeNextPath(searchParams.get('next'), '/');
  const shouldRedirect = status === 'authenticated';

  useEffect(() => {
    if (!shouldRedirect) return;
    router.replace(nextPath);
  }, [nextPath, router, shouldRedirect]);

  if (status === 'initializing' || shouldRedirect) {
    return <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center justify-end gap-2">
        <LanguageSwitcher
          compact
          locale={locale}
          onLocaleChange={setLocale}
          labels={{
            group: t('settings.languageTitle'),
            fa: t('settings.localeFa'),
            en: t('settings.localeEn'),
          }}
        />
        <ThemeSwitcher
          showLabels={false}
          label={t('settings.themeGroup')}
          labels={{
            light: t('settings.themeLightLabel'),
            dark: t('settings.themeDarkLabel'),
            system: t('settings.themeSystemLabel'),
          }}
        />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t('auth.loginTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('auth.loginDescription')}</p>
      </div>
      <LoginForm
        labels={{
          identifier: t('auth.identifier'),
          password: t('auth.password'),
          submit: t('auth.signIn'),
          submitting: t('auth.signingIn'),
          showPassword: t('auth.showPassword'),
          hidePassword: t('auth.hidePassword'),
          invalidCredentials: t('auth.invalidCredentials'),
          genericError: t('errors.generic'),
        }}
        t={t}
        onSuccess={() => {
          router.replace(resolveSafeNextPath(searchParams.get('next'), '/'));
        }}
      />
      <p className="text-sm text-muted-foreground">
        {t('auth.noAccount')}{' '}
        <Link className="font-medium text-foreground underline" href="/register">
          {t('auth.registerLink')}
        </Link>
      </p>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageContent />
    </Suspense>
  );
}
