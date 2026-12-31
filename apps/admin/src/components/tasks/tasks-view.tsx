'use client';

import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageLoader,
  StatusBadge,
} from '@devlab/ui';
import { loadErrorTitle, resolveErrorMessage } from '@devlab/auth';
import { useAdminProjects, useAdminTasks, useAdminUsers } from '@/hooks/use-admin-api';
import { useLocale } from '@/lib/locale';
import { STATUS_LABEL_PATH } from '@/lib/status';

export function TasksView() {
  const { t } = useLocale();
  const tasksQuery = useAdminTasks();
  const usersQuery = useAdminUsers();
  const projectsQuery = useAdminProjects();
  const tasks = tasksQuery.data;
  const users = usersQuery.data ?? [];
  const projects = projectsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title={t('tasks.title')} description={t('tasks.adminDescription')} />
      {tasksQuery.isError && !tasks ? (
        <ErrorState
          title={loadErrorTitle(tasksQuery.error, t)}
          description={resolveErrorMessage(tasksQuery.error, t)}
          action={
            <Button type="button" variant="outline" onClick={() => void tasksQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !tasks ? (
        <PageLoader label={t('common.loading')} hint={t('common.loadingHint')} />
      ) : (
        <>
        {tasksQuery.isError ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t('errors.backgroundRefresh')}
          </p>
        ) : null}
        {usersQuery.isError || projectsQuery.isError ? (
          <p className="text-sm text-destructive" role="alert">
            {t('errors.loadFailed')}
          </p>
        ) : null}
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium" scope="col">
                  {t('tasks.columnTitle')}
                </th>
                <th className="px-4 py-3 font-medium" scope="col">
                  {t('tasks.columnStatus')}
                </th>
                <th className="px-4 py-3 font-medium" scope="col">
                  {t('tasks.columnAssignee')}
                </th>
                <th className="px-4 py-3 font-medium" scope="col">
                  {t('tasks.columnProject')}
                </th>
              </tr>
            </thead>
            <tbody>
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8">
                    <EmptyState title={t('tasks.emptyTitle')} description={t('tasks.emptyDescription')} />
                  </td>
                </tr>
              ) : (
                tasks.map((task) => {
                  const assignee = users.find((user) => user.id === task.assigneeId);
                  const projectName =
                    projects.find((project) => project.id === task.projectId)?.name ?? task.projectId;
                  return (
                    <tr key={task.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-medium">{task.title}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={task.status} label={t(STATUS_LABEL_PATH[task.status])} />
                      </td>
                      <td className="px-4 py-3">
                        {assignee ? (
                          <span className="inline-flex items-center gap-2">
                            <Avatar name={assignee.name} size="sm" />
                            {assignee.name}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{t('common.unassigned')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{projectName}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
