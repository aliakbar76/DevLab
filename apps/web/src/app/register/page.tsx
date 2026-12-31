'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { RegisterForm } from '@devlab/auth';
import { LanguageSwitcher, ThemeSwitcher } from '@devlab/ui';
import { useLocale } from '@/lib/locale';

export default function RegisterPage() {
  const router = useRouter();
  const { locale, setLocale, t } = useLocale();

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
        <h1 className="text-2xl font-semibold tracking-tight">{t('auth.registerTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('auth.registerDescription')}</p>
      </div>
      <RegisterForm
        labels={{
          name: t('auth.fullName'),
          username: t('auth.username'),
          email: t('auth.email'),
          mobile: t('auth.mobile'),
          password: t('auth.password'),
          confirmPassword: t('auth.confirmPassword'),
          submit: t('auth.createAccount'),
          submitting: t('auth.creatingAccount'),
          showPassword: t('auth.showPassword'),
          hidePassword: t('auth.hidePassword'),
          conflict: t('auth.conflict'),
          genericError: t('errors.generic'),
        }}
        t={t}
        onSuccess={() => {
          router.replace('/login');
        }}
      />
      <p className="text-sm text-muted-foreground">
        {t('auth.haveAccount')}{' '}
        <Link className="font-medium text-foreground underline" href="/login">
          {t('auth.loginLink')}
        </Link>
      </p>
    </main>
  );
}
