'use client';

import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoader,
} from '@devlab/ui';
import { useAdminProjects } from '@/hooks/use-admin-api';
import { useLocale } from '@/lib/locale';

export function ProjectsView() {
  const { t } = useLocale();
  const projectsQuery = useAdminProjects();
  const projects = projectsQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader title={t('projects.title')} description={t('projects.adminDescription')} />
      {projectsQuery.isError ? (
        <ErrorState
          title={t('errors.loadFailed')}
          description={
            projectsQuery.error instanceof Error ? projectsQuery.error.message : t('errors.generic')
          }
          action={
            <Button type="button" variant="outline" onClick={() => void projectsQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !projects ? (
        <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />
      ) : projects.length === 0 ? (
        <EmptyState title={t('projects.emptyTitle')} description={t('dashboard.emptyRecentProjects')} />
      ) : (
        <div className="grid gap-3">
          {projects.map((project) => (
            <Card key={project.id}>
              <CardHeader>
                <CardTitle>{project.name}</CardTitle>
                <CardDescription>{project.description || t('common.noDescription')}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
