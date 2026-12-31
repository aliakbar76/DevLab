'use client';

import { formatNumber } from '@devlab/i18n';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoader,
  ProgressBar,
  StatMetric,
  StatusBadge,
  TASK_STATUSES,
} from '@devlab/ui';
import { loadErrorTitle, resolveErrorMessage } from '@devlab/auth';
import { useAdminStats } from '@/hooks/use-admin-api';
import { useLocale } from '@/lib/locale';
import { STATUS_LABEL_PATH } from '@/lib/status';

export function DashboardView() {
  const { t, locale } = useLocale();
  const statsQuery = useAdminStats();
  const stats = statsQuery.data;
  const totalTasks = stats?.totals.tasks ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader title={t('admin.title')} description={t('admin.disclaimer')} />

      {statsQuery.isError && !stats ? (
        <ErrorState
          title={loadErrorTitle(statsQuery.error, t)}
          description={resolveErrorMessage(statsQuery.error, t)}
          action={
            <Button type="button" variant="outline" onClick={() => void statsQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !stats ? (
        <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />
      ) : (
        <>
          {statsQuery.isError ? (
            <p className="text-sm text-muted-foreground" role="status">
              {t('errors.backgroundRefresh')}
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent>
                <StatMetric label={t('dashboard.users')} value={formatNumber(stats.totals.users, locale)} />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <StatMetric
                  label={t('dashboard.projects')}
                  value={formatNumber(stats.totals.projects, locale)}
                />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <StatMetric label={t('dashboard.tasks')} value={formatNumber(stats.totals.tasks, locale)} />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <StatMetric
                  label={t('dashboard.memberships')}
                  value={formatNumber(stats.totals.memberships ?? 0, locale)}
                />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('dashboard.tasksByStatus')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {TASK_STATUSES.map((status) => {
                  const count = stats.tasksByStatus[status] ?? 0;
                  const value = totalTasks === 0 ? 0 : (count / totalTasks) * 100;
                  return (
                    <ProgressBar
                      key={status}
                      value={value}
                      label={`${t(STATUS_LABEL_PATH[status])} · ${formatNumber(count, locale)}`}
                    />
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('dashboard.recentProjects')}</CardTitle>
              </CardHeader>
              <CardContent>
                {stats.recentProjects.length === 0 ? (
                  <EmptyState title={t('dashboard.emptyRecentProjects')} />
                ) : (
                  <ul className="space-y-4">
                    {stats.recentProjects.map((project) => (
                      <li key={project.id}>
                        <p className="font-medium">{project.name}</p>
                        <CardDescription>
                          {project.description || t('common.noDescription')}
                        </CardDescription>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t('dashboard.recentTasks')}</CardTitle>
            </CardHeader>
            <CardContent>
              {stats.recentTasks.length === 0 ? (
                <EmptyState title={t('dashboard.emptyRecentTasks')} />
              ) : (
                <ul className="divide-y divide-border">
                  {stats.recentTasks.map((task) => (
                    <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                      <span className="font-medium">{task.title}</span>
                      <StatusBadge status={task.status} label={t(STATUS_LABEL_PATH[task.status])} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
