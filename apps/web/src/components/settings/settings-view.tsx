'use client';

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
import { DemoUserSwitcher } from '@/components/demo-user-switcher';
import { useDemoUser } from '@/lib/demo-user';
import { useLocale } from '@/lib/locale';

export function SettingsView() {
  const { locale, setLocale, t } = useLocale();
  const { demoUserId, users } = useDemoUser();
  const currentUser = users.find((user) => user.id === demoUserId);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t('settings.title')} description={t('settings.description')} />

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

      <Card>
        <CardHeader>
          <CardTitle>{t('settings.demoUserTitle')}</CardTitle>
          <CardDescription>{t('settings.demoUserDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <DemoUserSwitcher />
          {currentUser ? (
            <p className="text-sm text-muted-foreground">
              {t('settings.currentUser', { name: currentUser.name, email: currentUser.email })}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
