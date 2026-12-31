'use client';

import type { Task, TaskStatus, UpdateTaskInput } from '@devlab/contracts';
import {
  Button,
  LoadingOverlay,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  TASK_STATUSES,
} from '@devlab/ui';
import { useLocale } from '@/lib/locale';
import { STATUS_LABEL_PATH, STATUS_OPTION_PATH } from '@/lib/status';

function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export function TaskRow({
  task,
  members,
  pending,
  onUpdate,
  onDelete,
}: {
  task: Task;
  members: { id: string; name: string }[];
  pending: boolean;
  onUpdate: (taskId: string, input: UpdateTaskInput) => Promise<void>;
  onDelete: (taskId: string) => void;
}) {
  const { t } = useLocale();
  const assigneeName = members.find((member) => member.id === task.assigneeId)?.name;

  return (
    <LoadingOverlay
      active={pending}
      label={t('common.updating')}
      className="rounded-xl border border-border bg-card p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold tracking-tight">{task.title}</h3>
            <StatusBadge status={task.status} label={t(STATUS_LABEL_PATH[task.status])} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {task.description || t('common.noDescription')}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {assigneeName
              ? t('tasks.assigneeLine', { name: assigneeName })
              : t('tasks.assigneeUnassigned')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select
            value={task.status}
            onValueChange={(status) => {
              if (!isTaskStatus(status)) return;
              void onUpdate(task.id, { status });
            }}
            disabled={pending}
          >
            <SelectTrigger className="w-36" aria-label={t('common.status')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {t(STATUS_OPTION_PATH[status])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={task.assigneeId ?? 'unassigned'}
            onValueChange={(value) => {
              void onUpdate(task.id, { assigneeId: value === 'unassigned' ? null : value });
            }}
            disabled={pending}
          >
            <SelectTrigger className="w-40" aria-label={t('common.assignee')}>
              <SelectValue placeholder={t('common.unassigned')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">{t('common.unassigned')}</SelectItem>
              {members.map((member) => (
                <SelectItem key={member.id} value={member.id}>
                  {member.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending}
            onClick={() => onDelete(task.id)}
          >
            {t('common.delete')}
          </Button>
        </div>
      </div>
    </LoadingOverlay>
  );
}
