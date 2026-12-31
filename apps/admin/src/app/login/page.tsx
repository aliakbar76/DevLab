'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoginForm, resolveSafeNextPath, useAuthStore } from '@devlab/auth';
import { LanguageSwitcher, PageLoader, ThemeSwitcher } from '@devlab/ui';
import { useLocale } from '@/lib/locale';

function AdminLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, setLocale, t } = useLocale();
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const clearAuthentication = useAuthStore((state) => state.clearAuthentication);
  const [adminError, setAdminError] = useState<string | null>(null);
  const nextPath = resolveSafeNextPath(searchParams.get('next'), '/');
  const shouldRedirect = status === 'authenticated' && Boolean(user?.isAdmin);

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
        <p className="text-sm text-muted-foreground">{t('admin.disclaimer')}</p>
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
          const current = useAuthStore.getState().user;
          if (!current?.isAdmin) {
            clearAuthentication();
            setAdminError(t('auth.adminOnly'));
            return;
          }
          router.replace(resolveSafeNextPath(searchParams.get('next'), '/'));
        }}
      />
      {adminError ? <p className="text-sm text-destructive">{adminError}</p> : null}
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLoginContent />
    </Suspense>
  );
}
