'use client';

import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { SessionsPanel, clearAuthentication, useAuthStore } from '@devlab/auth';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LanguageSwitcher,
  PageHeader,
  ThemeSwitcher,
} from '@devlab/ui';
import { useLocale } from '@/lib/locale';

export function SettingsView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { locale, setLocale, t } = useLocale();
  const user = useAuthStore((state) => state.user);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.accountTitle')}</CardTitle>
          <CardDescription>{t('settings.accountDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          {user ? (
            <p className="text-sm text-muted-foreground">
              {t('settings.currentUser', { name: user.name, email: user.email })}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('auth.sessionsTitle')}</CardTitle>
          <CardDescription>{t('auth.sessionsDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <SessionsPanel
            labels={{
              title: t('auth.sessionsTitle'),
              description: t('auth.sessionsDescription'),
              current: t('auth.sessionsCurrent'),
              revoke: t('auth.sessionsRevoke'),
              revokeAll: t('auth.sessionsRevokeAll'),
              empty: t('auth.sessionsEmpty'),
              loadError: t('auth.sessionsLoadError'),
              statusActive: t('auth.sessionsActive'),
              statusExpired: t('auth.sessionsExpired'),
              statusRevoked: t('auth.sessionsRevoked'),
            }}
            onCurrentSessionRevoked={() => {
              clearAuthentication();
              queryClient.clear();
              router.replace('/login');
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.languageTitle')}</CardTitle>
          <CardDescription>{t('settings.languageDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <LanguageSwitcher
            locale={locale}
            onLocaleChange={setLocale}
            labels={{
              group: t('settings.languageTitle'),
              fa: t('settings.localeFa'),
              en: t('settings.localeEn'),
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.appearanceTitle')}</CardTitle>
          <CardDescription>{t('settings.appearanceDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeSwitcher
            label={t('settings.themeGroup')}
            labels={{
              light: t('settings.themeLightLabel'),
              dark: t('settings.themeDarkLabel'),
              system: t('settings.themeSystemLabel'),
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
