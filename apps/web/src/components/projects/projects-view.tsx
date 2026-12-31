'use client';

import * as React from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { formatNumber } from '@devlab/i18n';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  PageHeader,
  ProgressBar,
  PageLoader,
} from '@devlab/ui';
import { CreateProjectDialog } from '@/components/projects/create-project-dialog';
import { useProjects } from '@/hooks/use-api';
import { loadErrorTitle, resolveErrorMessage } from '@devlab/auth';
import { useLocale } from '@/lib/locale';
import { percentComplete } from '@/lib/progress';

export function ProjectsView() {
  const { t, locale } = useLocale();
  const projectsQuery = useProjects();
  const [open, setOpen] = React.useState(false);
  const projects = projectsQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('projects.title')}
        description={t('projects.description')}
        actions={
          <Button type="button" onClick={() => setOpen(true)}>
            <Plus aria-hidden />
            {t('projects.newProject')}
          </Button>
        }
      />
      <CreateProjectDialog open={open} onOpenChange={setOpen} />

      {projectsQuery.isError && !projects ? (
        <ErrorState
          title={loadErrorTitle(projectsQuery.error, t)}
          description={resolveErrorMessage(projectsQuery.error, t)}
          action={
            <Button type="button" variant="outline" onClick={() => void projectsQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !projects ? (
        <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />
      ) : projects.length === 0 ? (
        <EmptyState
          title={t('projects.emptyTitle')}
          description={t('projects.emptyDescription')}
          action={
            <Button type="button" onClick={() => setOpen(true)}>
              <Plus aria-hidden />
              {t('projects.newProject')}
            </Button>
          }
        />
      ) : (
        <>
        {projectsQuery.isError ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t('errors.backgroundRefresh')}
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {projects.map((project) => (
            <Link key={project.id} href={`/projects/${project.id}`} className="block rounded-lg">
              <Card className="h-full transition-colors hover:border-primary/40">
                <CardHeader>
                  <CardTitle>{project.name}</CardTitle>
                  <CardDescription>{project.description || t('common.noDescription')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <ProgressBar
                    value={percentComplete(project.doneCount, project.taskCount)}
                    label={t('dashboard.taskProgress', {
                      done: formatNumber(project.doneCount, locale),
                      total: formatNumber(project.taskCount, locale),
                    })}
                  />
                </CardContent>
                <CardFooter>
                  <span className="type-support text-muted-foreground">
                    {t('dashboard.memberCount', {
                      count: formatNumber(project.memberCount, locale),
                    })}
                  </span>
                </CardFooter>
              </Card>
            </Link>
          ))}
        </div>
        </>
      )}
    </div>
  );
}
