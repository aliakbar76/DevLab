'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Spinner } from '@devlab/ui';
import { useUsers } from '@/hooks/use-api';
import { useDemoUser } from '@/lib/demo-user';
import { useLocale } from '@/lib/locale';

export function DemoUserSwitcher() {
  const { t } = useLocale();
  const { demoUserId, setDemoUserId, ready } = useDemoUser();
  const usersQuery = useUsers();
  const loading = !ready || usersQuery.isPending;

  if (loading) {
    return (
      <div
        className="inline-flex h-10 w-32 items-center justify-center gap-2 rounded-lg border border-border bg-surface-muted sm:w-52"
        role="status"
        aria-label={t('common.loading')}
      >
        <Spinner size="sm" className="text-primary" label={t('common.loading')} />
      </div>
    );
  }

  return (
    <Select value={demoUserId ?? undefined} onValueChange={setDemoUserId}>
      <SelectTrigger className="w-32 shrink-0 sm:w-52" aria-label={t('settings.demoUserAria')}>
        <SelectValue placeholder={t('settings.selectDemoUser')} />
      </SelectTrigger>
      <SelectContent>
        {(usersQuery.data ?? []).map((user) => (
          <SelectItem key={user.id} value={user.id}>
            {user.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
