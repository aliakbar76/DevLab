'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { updateProjectSchema, type UpdateProjectInput } from '@devlab/contracts';
import { formatNumber, formatPercent } from '@devlab/i18n';
import {
  Button,
  Card,
  CardContent,
  ErrorState,
  Input,
  Label,
  PageHeader,
  PageLoader,
  StatMetric,
  Textarea,
} from '@devlab/ui';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { MemberAvatars } from '@/components/member-avatars';
import {
  useDeleteProject,
  useProject,
  useProjectMembers,
  useProjectTasks,
  useUpdateProject,
} from '@/hooks/use-api';
import { errorMessage, validationMessage } from '@/lib/field-error';
import { useLocale } from '@/lib/locale';
import { percentComplete } from '@/lib/progress';

export function ProjectDetailView() {
  const params = useParams<{ id: string }>();
  const projectId = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const { t, locale } = useLocale();
  const projectQuery = useProject(projectId);
  const tasksQuery = useProjectTasks(projectId);
  const membersQuery = useProjectMembers(projectId);
  const updateProject = useUpdateProject(projectId);
  const deleteProject = useDeleteProject();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const project = projectQuery.data;
  const tasks = tasksQuery.data ?? [];
  const done = tasks.filter((task) => task.status === 'DONE').length;

  const form = useForm<UpdateProjectInput>({
    resolver: zodResolver(updateProjectSchema),
    values: {
      name: project?.name ?? '',
      description: project?.description ?? '',
    },
  });

  async function onSubmit(values: UpdateProjectInput) {
    try {
      await updateProject.mutateAsync(values);
    } catch {
      // Mutation error is rendered in the form.
    }
  }

  async function onDelete() {
    try {
      await deleteProject.mutateAsync(projectId);
      setConfirmOpen(false);
      router.push('/projects');
    } catch {
      // Dialog stays open and shows the error.
    }
  }

  if (projectQuery.isError || (!projectQuery.isPending && !project)) {
    return (
      <div className="space-y-4">
        <ErrorState
          title={t('errors.projectNotFound')}
          action={
            <Button asChild variant="outline">
              <Link href="/projects">{t('projects.backToProjects')}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (!project) {
    return <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />;
  }

  const nameError = validationMessage(form.formState.errors.name, t, 'name');

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm">
        <Link href="/projects">
          <ArrowLeft className="rtl:rotate-180" aria-hidden />
          {t('navigation.projects')}
        </Link>
      </Button>

      <PageHeader
        title={project.name}
        description={t('projects.editHint')}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/projects/${projectId}/tasks`}>{t('projects.openTasks')}</Link>
            </Button>
            <Button type="button" variant="destructive" onClick={() => setConfirmOpen(true)}>
              <Trash2 aria-hidden />
              {t('common.delete')}
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <MemberAvatars members={membersQuery.data ?? []} max={8} />
        {tasksQuery.data ? (
          <div className="grid flex-1 gap-4 sm:grid-cols-3">
            <StatMetric label={t('common.tasks')} value={formatNumber(tasks.length, locale)} />
            <StatMetric label={t('dashboard.completedTasks')} value={formatNumber(done, locale)} />
            <StatMetric
              label={t('dashboard.completion')}
              value={formatPercent(percentComplete(done, tasks.length), locale)}
            />
          </div>
        ) : tasksQuery.isPending ? (
          <PageLoader
            className="min-h-16 flex-1 py-6"
            label={t('common.loading')}
          />
        ) : null}
      </div>

      <Card>
        <CardContent>
          <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-xl space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">{t('common.name')}</Label>
              <Input id="name" aria-invalid={nameError ? true : undefined} {...form.register('name')} />
              {nameError ? <p className="text-xs text-destructive">{nameError}</p> : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">{t('common.description')}</Label>
              <Textarea id="description" {...form.register('description')} />
            </div>
            {updateProject.isError ? (
              <p className="text-sm text-destructive" role="alert">
                {errorMessage(updateProject.error, t('errors.saveFailed'))}
              </p>
            ) : null}
            <Button
              type="submit"
              loading={updateProject.isPending}
              loadingLabel={t('common.saving')}
            >
              {updateProject.isPending ? t('common.saving') : t('common.saveChanges')}
            </Button>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        title={t('dialogs.deleteProjectTitle')}
        description={t('dialogs.deleteProjectDescription')}
        confirmLabel={t('dialogs.delete')}
        cancelLabel={t('dialogs.cancel')}
        closeLabel={t('common.close')}
        pending={deleteProject.isPending}
        pendingLabel={t('common.deleting')}
        errorMessage={
          deleteProject.isError ? errorMessage(deleteProject.error, t('errors.deleteFailed')) : null
        }
        onOpenChange={setConfirmOpen}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
