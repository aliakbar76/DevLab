'use client';

import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { SessionsPanel, clearAuthentication } from '@devlab/auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader } from '@devlab/ui';
import { useLocale } from '@/lib/locale';

export default function AdminSettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useLocale();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={t('settings.title')} description={t('auth.sessionsDescription')} />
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
    </div>
  );
}
