'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Plus } from 'lucide-react';
import { formatNumber, formatPercent } from '@devlab/i18n';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoader,
  StatMetric,
  TASK_STATUSES,
} from '@devlab/ui';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { MemberAvatars } from '@/components/member-avatars';
import { CreateTaskDialog } from '@/components/tasks/create-task-dialog';
import { TaskRow } from '@/components/tasks/task-row';
import {
  useDeleteTask,
  useProject,
  useProjectMembers,
  useProjectTasks,
  useUpdateTask,
} from '@/hooks/use-api';
import { errorMessage } from '@/lib/field-error';
import { useLocale } from '@/lib/locale';
import { percentComplete } from '@/lib/progress';
import { STATUS_LABEL_PATH } from '@/lib/status';

export function TasksView() {
  const params = useParams<{ id: string }>();
  const projectId = typeof params.id === 'string' ? params.id : '';
  const { t, locale } = useLocale();
  const projectQuery = useProject(projectId);
  const tasksQuery = useProjectTasks(projectId);
  const membersQuery = useProjectMembers(projectId);
  const updateTask = useUpdateTask(projectId);
  const deleteTask = useDeleteTask(projectId);
  const [open, setOpen] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [pendingTaskId, setPendingTaskId] = React.useState<string | null>(null);
  const tasks = tasksQuery.data;
  const done = (tasks ?? []).filter((task) => task.status === 'DONE').length;

  async function onDelete() {
    if (!deleteId) return;
    try {
      await deleteTask.mutateAsync(deleteId);
      setDeleteId(null);
    } catch {
      // Dialog stays open and shows the error.
    }
  }

  if (projectQuery.isError) {
    return (
      <ErrorState
        title={t('errors.projectNotFound')}
        action={
          <Button asChild variant="outline">
            <Link href="/projects">{t('projects.backToProjects')}</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={`/projects/${projectId}`}>
            <ArrowLeft className="rtl:rotate-180" aria-hidden />
            {t('tasks.backToProject')}
          </Link>
        </Button>
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden />
          {t('tasks.newTask')}
        </Button>
      </div>
      <CreateTaskDialog projectId={projectId} open={open} onOpenChange={setOpen} />

      <PageHeader
        title={projectQuery.data?.name ?? t('tasks.title')}
        description={t('tasks.description')}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <MemberAvatars members={membersQuery.data ?? []} max={8} />
        {tasks ? (
          <div className="grid flex-1 gap-4 sm:grid-cols-3">
            <StatMetric label={t('common.tasks')} value={formatNumber(tasks.length, locale)} />
            <StatMetric label={t('dashboard.completedTasks')} value={formatNumber(done, locale)} />
            <StatMetric
              label={t('dashboard.completion')}
              value={formatPercent(percentComplete(done, tasks.length), locale)}
            />
          </div>
        ) : null}
      </div>

      {tasksQuery.isError ? (
        <ErrorState
          title={t('errors.loadFailed')}
          description={errorMessage(tasksQuery.error, t('errors.generic'))}
          action={
            <Button type="button" variant="outline" onClick={() => void tasksQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !tasks ? (
        <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title={t('tasks.emptyTitle')}
          description={t('tasks.emptyDescription')}
          action={
            <Button type="button" onClick={() => setOpen(true)}>
              <Plus aria-hidden />
              {t('tasks.newTask')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {TASK_STATUSES.map((status) => {
            const columnTasks = tasks.filter((task) => task.status === status);
            if (columnTasks.length === 0) return null;
            return (
              <div key={status} className="space-y-2">
                <h2 className="type-label text-muted-foreground">
                  {t(STATUS_LABEL_PATH[status])} · {formatNumber(columnTasks.length, locale)}
                </h2>
                {columnTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    members={membersQuery.data ?? []}
                    pending={pendingTaskId === task.id && updateTask.isPending}
                    onUpdate={async (taskId, input) => {
                      setPendingTaskId(taskId);
                      try {
                        await updateTask.mutateAsync({ taskId, input });
                      } finally {
                        setPendingTaskId(null);
                      }
                    }}
                    onDelete={setDeleteId}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteId != null}
        title={t('dialogs.deleteTaskTitle')}
        description={t('dialogs.deleteTaskDescription')}
        confirmLabel={t('dialogs.delete')}
        cancelLabel={t('dialogs.cancel')}
        closeLabel={t('common.close')}
        pending={deleteTask.isPending}
        pendingLabel={t('common.deleting')}
        errorMessage={deleteTask.isError ? errorMessage(deleteTask.error, t('errors.deleteFailed')) : null}
        onOpenChange={(next) => {
          if (!next) setDeleteId(null);
        }}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
