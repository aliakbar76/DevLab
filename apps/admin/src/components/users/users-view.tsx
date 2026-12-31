'use client';

import { Avatar, Button, EmptyState, ErrorState, PageHeader, PageLoader } from '@devlab/ui';
import { loadErrorTitle, resolveErrorMessage } from '@devlab/auth';
import { useAdminUsers } from '@/hooks/use-admin-api';
import { useLocale } from '@/lib/locale';

export function UsersView() {
  const { t } = useLocale();
  const usersQuery = useAdminUsers();
  const users = usersQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader title={t('users.title')} description={t('users.description')} />
      {usersQuery.isError && !users ? (
        <ErrorState
          title={loadErrorTitle(usersQuery.error, t)}
          description={resolveErrorMessage(usersQuery.error, t)}
          action={
            <Button type="button" variant="outline" onClick={() => void usersQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !users ? (
        <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />
      ) : users.length === 0 ? (
        <EmptyState title={t('users.emptyTitle')} description={t('users.emptyDescription')} />
      ) : (
        <>
        {usersQuery.isError ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t('errors.backgroundRefresh')}
          </p>
        ) : null}
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium" scope="col">
                  {t('users.columnName')}
                </th>
                <th className="px-4 py-3 font-medium" scope="col">
                  {t('users.columnEmail')}
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-3 font-medium">
                      <Avatar name={user.name} size="sm" />
                      {user.name}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{user.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
