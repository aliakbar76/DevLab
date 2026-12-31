'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { formatNumber, formatPercent } from '@devlab/i18n';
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
} from '@devlab/ui';
import { useAuthStore } from '@devlab/auth';
import { MemberAvatars } from '@/components/member-avatars';
import { useDashboard } from '@/hooks/use-api';
import { useLocale } from '@/lib/locale';
import { percentComplete } from '@/lib/progress';
import { resolveErrorMessage } from '@devlab/auth';
import { STATUS_LABEL_PATH } from '@/lib/status';

export function OverviewView() {
  const { t, locale } = useLocale();
  const currentUser = useAuthStore((state) => state.user);
  const dashboardQuery = useDashboard();
  const data = dashboardQuery.data;

  return (
    <div className="space-y-8">
      <PageHeader
        title={t('navigation.overview')}
        description={
          currentUser
            ? `${t('dashboard.heroDescription')} ${t('dashboard.actingAs', { name: currentUser.name })}`
            : t('dashboard.heroDescription')
        }
      />

      {dashboardQuery.isError && !data ? (
        <ErrorState
          title={t('errors.loadFailed')}
          description={resolveErrorMessage(dashboardQuery.error, t)}
          action={
            <Button type="button" variant="outline" onClick={() => void dashboardQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !data ? (
        <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />
      ) : (
        <>
          {dashboardQuery.isError ? (
            <p className="text-sm text-muted-foreground" role="status">
              {t('errors.backgroundRefresh')}
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent>
                <StatMetric
                  label={t('dashboard.projects')}
                  value={formatNumber(data.totals.projects, locale)}
                />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <StatMetric
                  label={t('dashboard.activeTasks')}
                  value={formatNumber(data.totals.activeTasks, locale)}
                />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <StatMetric
                  label={t('dashboard.completedTasks')}
                  value={formatNumber(data.totals.completedTasks, locale)}
                />
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <StatMetric
                  label={t('dashboard.completion')}
                  value={formatPercent(data.totals.completionPercent, locale)}
                />
              </CardContent>
            </Card>
          </div>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="type-section">{t('dashboard.recentProjects')}</h2>
              <Link
                href="/projects"
                className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
              >
                {t('common.viewAll')}
                <ArrowRight className="size-4 rtl:rotate-180" aria-hidden />
              </Link>
            </div>
            {data.recentProjects.length === 0 ? (
              <EmptyState title={t('dashboard.emptyProjects')} />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {data.recentProjects.map((project) => (
                  <Link key={project.id} href={`/projects/${project.id}`} className="block rounded-lg">
                    <Card className="h-full transition-colors hover:border-primary/40">
                      <CardHeader>
                        <CardTitle>{project.name}</CardTitle>
                        <CardDescription>
                          {project.description || t('common.noDescription')}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <ProgressBar
                          value={percentComplete(project.doneCount, project.taskCount)}
                          label={t('dashboard.taskProgress', {
                            done: formatNumber(project.doneCount, locale),
                            total: formatNumber(project.taskCount, locale),
                          })}
                        />
                        <div className="flex items-center justify-between gap-3">
                          <MemberAvatars members={project.members} total={project.memberCount} />
                          <span className="type-support text-muted-foreground">
                            {t('dashboard.memberCount', {
                              count: formatNumber(project.memberCount, locale),
                            })}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="type-section">{t('dashboard.assignedTasks')}</h2>
            {data.assignedTasks.length === 0 ? (
              <EmptyState title={t('dashboard.emptyAssigned')} />
            ) : (
              <Card>
                <CardContent>
                  <ul className="divide-y divide-border">
                    {data.assignedTasks.map((task) => (
                      <li key={task.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <Link
                            href={`/projects/${task.project.id}/tasks`}
                            className="font-semibold tracking-tight hover:text-primary"
                          >
                            {task.title}
                          </Link>
                          <p className="text-sm text-muted-foreground">{task.project.name}</p>
                        </div>
                        <StatusBadge status={task.status} label={t(STATUS_LABEL_PATH[task.status])} />
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </section>
        </>
      )}
    </div>
  );
}
